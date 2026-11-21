import calendar
from datetime import date, timedelta
from decimal import ROUND_DOWN
from uuid import uuid4

from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from apps.clientes.models import Cliente
from apps.financeiro.domain import (
    CENTAVO, ZERO, assinatura, chave_uuid, conferir_repeticao, dinheiro,
    exigir_usuario, salvar_idempotente,
)
from apps.financeiro.models import Pagamento, Parcela

from .models import ItemVenda, Venda


LIMITE_VEZES = 10
LIMIAR_ENTRADA_OBRIGATORIA = 5600


def vencimento_mensal(primeiro, offset):
    """Anchor every due date on the original day, clamped to the month's last day."""
    month_index = primeiro.year * 12 + primeiro.month - 1 + offset
    year, month_zero = divmod(month_index, 12)
    month = month_zero + 1
    return date(year, month, min(primeiro.day, calendar.monthrange(year, month)[1]))


def _valores_venda(itens, valor_total, valor_entrada):
    if not itens:
        raise ValidationError({"itens": "Informe ao menos um item."})
    linhas = []
    for item in itens:
        descricao = item.get("descricao", "").strip()
        quantidade = item.get("quantidade")
        if not descricao or len(descricao) > 255:
            raise ValidationError({"itens": "Informe uma descrição com até 255 caracteres."})
        if type(quantidade) is not int or not 1 <= quantidade <= 2147483647:
            raise ValidationError({"itens": "A quantidade de cada item deve ser um inteiro positivo."})
        unitario = dinheiro(item.get("valor_unitario"), "valor_unitario")
        total_item = dinheiro(unitario * quantidade, "itens")
        if unitario <= ZERO:
            raise ValidationError({"itens": "O valor unitário deve ser maior que zero."})
        linhas.append({"descricao": descricao, "quantidade": quantidade,
                       "valor_unitario": unitario, "valor_total": total_item,
                       "observacoes": item.get("observacoes", "")})
    total = dinheiro(sum((linha["valor_total"] for linha in linhas), ZERO), "valor_total")
    if valor_total is not None and dinheiro(valor_total, "valor_total") != total:
        raise ValidationError({"valor_total": "O total informado deve corresponder à soma dos itens."})
    entrada = dinheiro(valor_entrada, "valor_entrada")
    if entrada < ZERO or entrada > total:
        raise ValidationError({"valor_entrada": "A entrada deve estar entre zero e o total da venda."})
    return linhas, total, entrada


def _calcular_plano(total, entrada, forma_entrada, quantidade_parcelas, total_vezes,
                    data_venda, primeiro_vencimento):
    if total >= LIMIAR_ENTRADA_OBRIGATORIA and entrada == ZERO:
        raise ValidationError({"valor_entrada": "Informe uma entrada para vendas a partir de R$ 5.600,00."})
    if entrada > ZERO and forma_entrada not in Pagamento.Forma.values:
        raise ValidationError({"forma_entrada": "Informe a forma de recebimento da entrada."})
    if entrada == ZERO and forma_entrada is not None:
        raise ValidationError({"forma_entrada": "Não informe forma de entrada quando a entrada for zero."})

    if (quantidade_parcelas is None) == (total_vezes is None):
        raise ValidationError({"total_vezes": "Informe apenas total_vezes ou quantidade_parcelas."})
    tem_entrada = int(entrada > ZERO)
    campo = "total_vezes"
    if total_vezes is None:
        campo = "quantidade_parcelas"
        if type(quantidade_parcelas) is not int or quantidade_parcelas < 0:
            raise ValidationError({campo: "Informe um inteiro a partir de zero."})
        total_vezes = quantidade_parcelas + tem_entrada
    if type(total_vezes) is not int or not 1 <= total_vezes <= LIMITE_VEZES:
        raise ValidationError({campo: "O total da compra deve ser de 1 a 10 vezes, incluindo a entrada."})

    futuras = total_vezes - tem_entrada
    financiado = total - entrada
    if financiado == ZERO and futuras != 0:
        raise ValidationError({campo: "Venda à vista é paga em uma vez, sem parcelas futuras."})
    if financiado > ZERO and futuras == 0:
        raise ValidationError({campo: "Informe pelo menos uma parcela futura para financiar o saldo."})
    if financiado < CENTAVO * futuras:
        raise ValidationError({campo: "Não é possível gerar parcelas menores que um centavo."})

    if data_venda is not None and type(data_venda) is not date:
        raise ValidationError({"data_venda": "Informe uma data de compra válida."})
    data_venda = data_venda or timezone.localdate()
    try:
        primeiro = data_venda + timedelta(days=30) if futuras else None
        vencimentos = [vencimento_mensal(primeiro, index) for index in range(futuras)]
    except (ValueError, OverflowError):
        raise ValidationError({"data_venda": "O plano ultrapassa o limite de datas suportado."})
    if primeiro_vencimento is not None and (
        type(primeiro_vencimento) is not date or primeiro_vencimento != primeiro
    ):
        raise ValidationError({"primeiro_vencimento": (
            "O primeiro vencimento deve ser 30 dias corridos após a compra."
            if futuras else "Venda à vista não possui vencimento."
        )})

    parcelas = []
    if futuras:
        base = (financiado / futuras).quantize(CENTAVO, rounding=ROUND_DOWN)
        parcelas = [
            {
                "numero": numero,
                "vencimento": vencimento,
                "valor_original": base if numero < futuras else financiado - base * (futuras - 1),
            }
            for numero, vencimento in enumerate(vencimentos, start=1)
        ]
    return {
        "data_venda": data_venda,
        "valor_total": total,
        "valor_entrada": entrada,
        "valor_financiado": financiado,
        "total_vezes": total_vezes,
        "parcelas_futuras": futuras,
        "primeiro_vencimento": primeiro,
        "parcelas": parcelas,
    }


def simular_venda(*, cliente_id, itens, valor_entrada, usuario, quantidade_parcelas=None,
                  total_vezes=None, primeiro_vencimento=None, valor_total=None,
                  data_venda=None, forma_entrada=None, observacoes=""):
    exigir_usuario(usuario)
    _, total, entrada = _valores_venda(itens, valor_total, valor_entrada)
    if not Cliente.objects.filter(pk=cliente_id, ativo=True).exists():
        raise ValidationError({"cliente": "Selecione um cliente existente e ativo."})
    plano = _calcular_plano(total, entrada, forma_entrada, quantidade_parcelas, total_vezes,
                            data_venda, primeiro_vencimento)
    return {**plano, "observacoes": observacoes}


@transaction.atomic
def registrar_venda(*, cliente_id, itens, valor_entrada, usuario, chave_idempotencia,
                    quantidade_parcelas=None, total_vezes=None, primeiro_vencimento=None,
                    valor_total=None, data_venda=None, forma_entrada=None, observacoes=""):
    exigir_usuario(usuario)
    chave = chave_uuid(chave_idempotencia)
    linhas, total, entrada = _valores_venda(itens, valor_total, valor_entrada)
    # Preserve the legacy hash and keep omitted dates stable across midnight.
    dados_assinatura = {
        "cliente": cliente_id, "itens": linhas, "entrada": entrada,
        "parcelas": quantidade_parcelas, "primeiro": primeiro_vencimento,
        "data": data_venda, "forma": forma_entrada, "observacoes": observacoes,
        "usuario": usuario.pk,
    }
    if total_vezes is not None:
        dados_assinatura["total_vezes"] = total_vezes
    digest = assinatura(dados_assinatura)
    try:
        cliente = Cliente.objects.select_for_update().get(pk=cliente_id)
    except Cliente.DoesNotExist:
        raise ValidationError({"cliente": "Cliente não encontrado."})
    anterior = Venda.objects.filter(chave_idempotencia=chave).first()
    if anterior:
        return conferir_repeticao(anterior, digest)
    if not cliente.ativo:
        raise ValidationError({"cliente": "O cliente deve estar ativo para registrar uma venda."})
    plano = _calcular_plano(total, entrada, forma_entrada, quantidade_parcelas, total_vezes,
                            data_venda, primeiro_vencimento)
    venda, nova = salvar_idempotente(Venda(
        cliente=cliente, valor_total=total, valor_entrada=entrada,
        valor_financiado=plano["valor_financiado"], quantidade_parcelas=plano["parcelas_futuras"],
        primeiro_vencimento=plano["primeiro_vencimento"], data_venda=plano["data_venda"],
        observacoes=observacoes,
        responsavel=usuario, chave_idempotencia=chave, requisicao_hash=digest,
    ))
    if not nova:
        return venda
    for linha in linhas:
        ItemVenda(venda=venda, **linha).save(_via_servico=True)
    if entrada > ZERO:
        Pagamento(
            venda=venda, tipo=Pagamento.Tipo.ENTRADA, valor=entrada,
            forma_pagamento=forma_entrada, responsavel=usuario,
            chave_idempotencia=uuid4(), requisicao_hash=digest,
        ).save(_via_servico=True)
    for parcela in plano["parcelas"]:
        Parcela(venda=venda, **parcela).save(_via_servico=True)
    return venda


def bloquear_venda(venda_id):
    """All financial writes lock customer → sale → installment → payment."""
    try:
        cliente_id = Venda.objects.values_list("cliente_id", flat=True).get(pk=venda_id)
        Cliente.objects.select_for_update().get(pk=cliente_id)
        return Venda.objects.select_for_update().get(pk=venda_id)
    except (Venda.DoesNotExist, Cliente.DoesNotExist):
        raise ValidationError({"venda": "Venda não encontrada."})


@transaction.atomic
def cancelar_venda(*, venda_id, usuario, motivo):
    exigir_usuario(usuario)
    motivo = motivo.strip()
    if not motivo:
        raise ValidationError({"motivo": "Informe o motivo do cancelamento."})
    venda = bloquear_venda(venda_id)
    if venda.status == Venda.Status.CANCELADA:
        if venda.motivo_cancelamento != motivo:
            raise ValidationError({"motivo": "A venda já foi cancelada com outro motivo."})
        return venda
    if venda.pagamentos.filter(status=Pagamento.Status.VALIDO).exists():
        raise ValidationError({"venda": "Estorne todos os recebimentos, inclusive a entrada, antes de cancelar. Não há reembolso automático."})
    venda.status = Venda.Status.CANCELADA
    venda.cancelada_em = timezone.now()
    venda.cancelada_por = usuario
    venda.motivo_cancelamento = motivo
    venda.save(_via_servico=True, update_fields=["status", "cancelada_em", "cancelada_por", "motivo_cancelamento", "atualizado_em"])
    return venda
