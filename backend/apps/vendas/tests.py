from datetime import UTC, date, datetime, timedelta
from decimal import Decimal
from unittest.mock import patch
from uuid import uuid4

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient, APITestCase

from apps.clientes.models import Cliente
from apps.financeiro.domain import assinatura
from apps.financeiro.models import Pagamento, Parcela
from apps.financeiro.services import estornar_pagamento, registrar_pagamento

from .models import ItemVenda, Venda
from .services import cancelar_venda, registrar_venda, vencimento_mensal


class VendaFixtureMixin:
    def setUp(self):
        super().setUp()
        self.user = get_user_model().objects.create_user(username="operador-vendas")
        self.cliente = Cliente.objects.create(nome="Ana", telefone="85999991234")

    def dados_venda(self, **kwargs):
        return {
            "cliente_id": self.cliente.pk,
            "itens": [{"descricao": "Geladeira", "quantidade": 1, "valor_unitario": "2400.00"}],
            "valor_entrada": "400.00", "forma_entrada": "pix", "quantidade_parcelas": 4,
            "data_venda": date(2030, 1, 1), "usuario": self.user,
            "chave_idempotencia": uuid4(), **kwargs,
        }

    def venda(self, **kwargs):
        return registrar_venda(**self.dados_venda(**kwargs))

    def pagar(self, parcela, valor="100.00", **kwargs):
        return registrar_pagamento(**{
            "parcela_id": parcela.pk, "valor": valor, "forma_pagamento": "pix",
            "usuario": self.user, "chave_idempotencia": uuid4(), **kwargs,
        })


class VendaServiceTests(VendaFixtureMixin, TestCase):
    def test_venda_valida_itens_entrada_e_parcelas(self):
        venda = self.venda()
        self.assertEqual(venda.valor_financiado, Decimal("2000.00"))
        self.assertEqual(venda.itens.get().valor_total, Decimal("2400.00"))
        self.assertEqual(list(venda.parcelas.values_list("valor_original", flat=True)), [Decimal("500.00")] * 4)
        entrada = venda.pagamentos.get()
        self.assertEqual(entrada.tipo, "entrada")
        self.assertEqual(entrada.valor, Decimal("400.00"))
        self.assertIsNone(entrada.parcela_id)
        self.assertEqual(entrada.responsavel, self.user)

    def test_sem_cliente(self):
        with self.assertRaises(ValidationError):
            self.venda(cliente_id=None)
        self.assertFalse(Venda.objects.exists())

    def test_cliente_inativo(self):
        self.cliente.ativo = False
        self.cliente.save()
        with self.assertRaises(ValidationError):
            self.venda()

    def test_entrada_maior_que_total_e_negativa(self):
        for entrada in ("2400.01", "-0.01"):
            with self.subTest(entrada=entrada), self.assertRaises(ValidationError):
                self.venda(valor_entrada=entrada)

    def test_itens_invalidos(self):
        for itens in ([], [{"descricao": "", "quantidade": 1, "valor_unitario": "10.00"}],
                      [{"descricao": "TV", "quantidade": 0, "valor_unitario": "10.00"}],
                      [{"descricao": "TV", "quantidade": 1, "valor_unitario": "-10.00"}],
                      [{"descricao": "TV", "quantidade": 1, "valor_unitario": "0.00"}]):
            with self.subTest(itens=itens), self.assertRaises(ValidationError):
                self.venda(itens=itens)

    def test_total_divergente(self):
        with self.assertRaises(ValidationError):
            self.venda(valor_total="2399.99")

    def test_soma_multiplos_itens(self):
        venda = self.venda(itens=[
            {"descricao": "A", "quantidade": 2, "valor_unitario": "1000.00"},
            {"descricao": "B", "quantidade": 4, "valor_unitario": "100.00"},
        ], valor_total="2400.00")
        self.assertEqual(venda.valor_total, Decimal("2400.00"))
        self.assertEqual(venda.itens.count(), 2)

    def test_venda_a_vista(self):
        venda = self.venda(valor_entrada="2400.00", quantidade_parcelas=0, primeiro_vencimento=None)
        self.assertEqual(venda.valor_financiado, Decimal("0.00"))
        self.assertEqual(venda.total_vezes, 1)
        self.assertIsNone(venda.primeiro_vencimento)
        self.assertFalse(venda.parcelas.exists())
        self.assertEqual(venda.pagamentos.get().valor, Decimal("2400.00"))

    def test_plano_invalido(self):
        for changes in ({"quantidade_parcelas": 0}, {"quantidade_parcelas": -1},
                        {"primeiro_vencimento": date(2030, 1, 30)}, {"quantidade_parcelas": 1201},
                        {"valor_entrada": "2400.00"}, {"forma_entrada": None}):
            with self.subTest(changes=changes), self.assertRaises(ValidationError):
                self.venda(**changes)

    def test_arredondamento_e_menor_centavo(self):
        venda = self.venda(itens=[{"descricao": "TV", "quantidade": 1, "valor_unitario": "100.00"}],
                           valor_entrada="0.00", forma_entrada=None, quantidade_parcelas=3)
        valores = list(venda.parcelas.values_list("valor_original", flat=True))
        self.assertEqual(valores, [Decimal("33.33"), Decimal("33.33"), Decimal("33.34")])
        self.assertEqual(sum(valores), venda.valor_financiado)
        with self.assertRaises(ValidationError):
            self.venda(itens=[{"descricao": "TV", "quantidade": 1, "valor_unitario": "0.02"}],
                       valor_entrada="0.00", forma_entrada=None, quantidade_parcelas=3)

    def test_datas_fevereiro_e_ancora_original(self):
        for year, feb_day in ((2028, 29), (2030, 28)):
            primeiro = date(year, 1, 31)
            self.assertEqual(vencimento_mensal(primeiro, 1), date(year, 2, feb_day))
            self.assertEqual(vencimento_mensal(primeiro, 2), date(year, 3, 31))
            self.assertEqual(vencimento_mensal(primeiro, 3), date(year, 4, 30))
        self.assertEqual(vencimento_mensal(date(2029, 12, 30), 1), date(2030, 1, 30))
        venda = self.venda()
        self.assertEqual(list(venda.parcelas.values_list("vencimento", flat=True)),
                         [date(2030, 1, 31), date(2030, 2, 28), date(2030, 3, 31), date(2030, 4, 30)])

    def test_idempotencia_venda_e_conflito(self):
        data = self.dados_venda()
        first = registrar_venda(**data)
        self.assertEqual(registrar_venda(**data).pk, first.pk)
        self.assertEqual(Venda.objects.count(), 1)
        self.assertEqual(Parcela.objects.count(), 4)
        self.assertEqual(Pagamento.objects.count(), 1)
        with self.assertRaises(ValidationError):
            registrar_venda(**{**data, "valor_entrada": "500.00"})

    def test_atomicidade_falha_na_geracao(self):
        with patch.object(Parcela, "save", side_effect=ValidationError("Falha simulada")):
            with self.assertRaises(ValidationError):
                self.venda()
        self.assertFalse(Venda.objects.exists())
        self.assertFalse(ItemVenda.objects.exists())
        self.assertFalse(Pagamento.objects.exists())

    def test_rejeita_float_e_fracoes_de_centavo(self):
        for valor in (1.5, "1.001", "NaN", "Infinity"):
            with self.subTest(valor=valor), self.assertRaises(ValidationError):
                self.venda(valor_entrada=valor)

    def test_cancelar_sem_recebimentos(self):
        venda = self.venda(valor_entrada="0.00", forma_entrada=None)
        cancelar_venda(venda_id=venda.pk, usuario=self.user, motivo="Venda incorreta")
        venda.refresh_from_db()
        self.assertEqual(venda.status, "cancelada")
        self.assertEqual(venda.cancelada_por, self.user)
        self.assertIsNotNone(venda.cancelada_em)
        self.assertEqual(venda.parcelas.count(), 4)
        self.assertEqual(cancelar_venda(venda_id=venda.pk, usuario=self.user, motivo="Venda incorreta").pk, venda.pk)

    def test_cancelamento_bloqueado_por_entrada(self):
        venda = self.venda()
        with self.assertRaises(ValidationError):
            cancelar_venda(venda_id=venda.pk, usuario=self.user, motivo="Erro")
        venda.refresh_from_db()
        self.assertEqual(venda.status, "ativa")

    def test_cancelamento_exige_estorno_de_todos_recebimentos(self):
        venda = self.venda()
        pagamento = self.pagar(venda.parcelas.first())
        estornar_pagamento(pagamento_id=venda.pagamentos.get(tipo="entrada").pk, usuario=self.user, motivo="Correção")
        with self.assertRaises(ValidationError):
            cancelar_venda(venda_id=venda.pk, usuario=self.user, motivo="Erro")
        estornar_pagamento(pagamento_id=pagamento.pk, usuario=self.user, motivo="Correção")
        cancelar_venda(venda_id=venda.pk, usuario=self.user, motivo="Erro")
        self.assertEqual(venda.pagamentos.count(), 2)
        self.assertEqual(venda.parcelas.count(), 4)

    def test_historico_protegido_por_cliente(self):
        self.venda()
        from django.db.models.deletion import ProtectedError
        with self.assertRaises(ProtectedError):
            self.cliente.delete()


class VendaAPITests(VendaFixtureMixin, APITestCase):
    def setUp(self):
        super().setUp()
        self.client.force_authenticate(self.user)
        self.url = reverse("venda-list")
        self.simulacao = reverse("venda-simular")

    def payload(self, **changes):
        data = self.dados_venda()
        data.pop("usuario")
        data["cliente"] = data.pop("cliente_id")
        return {**data, **changes}

    def test_criar_listar_consultar_parcelas(self):
        response = self.client.post(self.url, self.payload(), format="json")
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["valor_financiado"], "2000.00")
        self.assertEqual(len(response.data["parcelas"]), 4)
        pk = response.data["id"]
        self.assertEqual(self.client.get(reverse("venda-detail", args=[pk])).status_code, 200)
        self.assertEqual(self.client.get(self.url).data["count"], 1)
        self.assertEqual(self.client.get(reverse("venda-parcelas", args=[pk])).data["count"], 4)

    def test_campos_derivados_e_cliente_obrigatorio(self):
        for field in ("valor_financiado", "status", "responsavel", "criado_em"):
            response = self.client.post(self.url, self.payload(**{field: "123"}), format="json")
            self.assertEqual(response.status_code, 400)
            self.assertIn(field, response.data)
        data = self.payload()
        data.pop("cliente")
        self.assertEqual(self.client.post(self.url, data, format="json").status_code, 400)

    def test_idempotencia_api(self):
        data = self.payload()
        one = self.client.post(self.url, data, format="json")
        two = self.client.post(self.url, data, format="json")
        self.assertEqual(one.status_code, 201)
        self.assertEqual(two.data["id"], one.data["id"])
        self.assertEqual(Venda.objects.count(), 1)

    def test_cancelar_api_e_sem_edicao_ou_delete(self):
        venda = self.venda(valor_entrada="0.00", forma_entrada=None)
        url = reverse("venda-detail", args=[venda.pk])
        for method in ("put", "patch", "delete"):
            self.assertEqual(getattr(self.client, method)(url, {}, format="json").status_code, 405)
        response = self.client.post(reverse("venda-cancelar", args=[venda.pk]), {"motivo": "Erro"})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data["status"], "cancelada")

    def test_filtros_cliente_periodo_status(self):
        self.venda(data_venda=date(2030, 1, 10))
        self.venda(data_venda=date(2030, 2, 10))
        response = self.client.get(self.url, {"cliente": self.cliente.pk, "data_inicio": "2030-02-01", "status": "ativa"})
        self.assertEqual(response.data["count"], 1)
        self.assertEqual(self.client.get(self.url, {"status": "invalido"}).status_code, 400)
        self.assertEqual(self.client.get(self.url, {"data_inicio": "abc"}).status_code, 400)

    def test_permissoes_e_sessao(self):
        self.client.force_authenticate(user=None)
        self.assertEqual(self.client.get(self.url).status_code, 403)
        simular = self.payload()
        simular.pop("chave_idempotencia")
        self.assertEqual(self.client.post(self.simulacao, simular, format="json").status_code, 403)
        self.client.force_login(self.user)
        self.assertEqual(self.client.get(self.url).status_code, 200)
        client = APIClient(enforce_csrf_checks=True)
        client.force_login(self.user)
        self.assertEqual(client.post(self.simulacao, simular, format="json").status_code, 403)

    def payload_comercial(self, total, entrada, vezes, **extras):
        data = self.payload(
            itens=[{"descricao": "Compra", "quantidade": 1, "valor_unitario": total}],
            valor_entrada=entrada, forma_entrada="pix" if Decimal(entrada) else None,
            total_vezes=vezes, **extras,
        )
        data.pop("quantidade_parcelas")
        return data

    def test_simulacao_e_gravacao_dos_planos_comerciais(self):
        for total, entrada, futuras in (
            ("5599.99", "0.00", 10),
            ("5600.00", "0.01", 9),
            ("6000.00", "600.00", 9),
        ):
            with self.subTest(total=total, entrada=entrada):
                data = self.payload_comercial(total, entrada, 10, data_venda="2027-01-31",
                                              observacoes="Condições combinadas")
                preview = self.client.post(
                    self.simulacao, {k: v for k, v in data.items() if k != "chave_idempotencia"},
                    format="json",
                )
                self.assertEqual(preview.status_code, 200, preview.data)
                plano = preview.data
                self.assertFalse(Venda.objects.filter(chave_idempotencia=data["chave_idempotencia"]).exists())
                self.assertEqual(plano["total_vezes"], 10)
                self.assertEqual(plano["parcelas_futuras"], futuras)
                self.assertEqual(plano["primeiro_vencimento"], "2027-03-02")
                self.assertEqual(plano["observacoes"], "Condições combinadas")

                resposta = self.client.post(self.url, {
                    **data, "data_venda": plano["data_venda"],
                    "primeiro_vencimento": plano["primeiro_vencimento"],
                }, format="json")
                self.assertEqual(resposta.status_code, 201, resposta.data)
                for campo in plano.keys() - {"parcelas"}:
                    self.assertEqual(resposta.data[campo], plano[campo])
                venda = Venda.objects.get(pk=resposta.data["id"])
                parcelas = list(venda.parcelas.order_by("numero"))
                self.assertEqual(resposta.data["quantidade_parcelas"], futuras)
                self.assertEqual(len(parcelas), futuras)
                self.assertEqual(sum(p.valor_original for p in parcelas), Decimal(total) - Decimal(entrada))
                self.assertEqual(plano["parcelas"], [
                    {"numero": p.numero, "vencimento": p.vencimento.isoformat(),
                     "valor_original": str(p.valor_original)} for p in parcelas
                ])
                if Decimal(entrada):
                    self.assertEqual(venda.pagamentos.get(tipo="entrada").valor, Decimal(entrada))
                else:
                    self.assertFalse(venda.pagamentos.exists())
                if total == "6000.00":
                    self.assertEqual([p.valor_original for p in parcelas], [Decimal("600.00")] * 9)

    def test_http_nao_contorna_regras_de_venda(self):
        casos = [
            (self.payload_comercial("5600.00", "0.00", 10), "valor_entrada"),
            (self.payload_comercial("100.00", "0.00", 11), "total_vezes"),
            (self.payload(quantidade_parcelas=10), "quantidade_parcelas"),
            (self.payload(total_vezes=4), "total_vezes"),
            (self.payload(primeiro_vencimento="2030-02-01"), "primeiro_vencimento"),
            (self.payload(data_venda="2027-02-29"), "data_venda"),
            (self.payload(data_venda="9999-12-15"), "data_venda"),
            (self.payload(forma_entrada=None), "forma_entrada"),
            (self.payload(parcelas_futuras=1), "parcelas_futuras"),
            (self.payload(cliente_de_confianca=True), "cliente_de_confianca"),
        ]
        for data, campo in casos:
            with self.subTest(campo=campo, data=data):
                for endpoint in (self.url, self.simulacao):
                    payload = dict(data)
                    if endpoint == self.simulacao:
                        payload.pop("chave_idempotencia")
                    resposta = self.client.post(endpoint, payload, format="json")
                    self.assertEqual(resposta.status_code, 400, resposta.data)
                    self.assertIn(campo, resposta.data)
        self.assertFalse(Venda.objects.exists())
        self.assertFalse(Pagamento.objects.exists())
        self.assertFalse(Parcela.objects.exists())

    def test_datas_corridas_ancoragem_e_venda_retroativa(self):
        for compra, esperado in (
            ("2027-01-31", ["2027-03-02", "2027-04-02", "2027-05-02", "2027-06-02"]),
            ("2028-01-31", ["2028-03-01", "2028-04-01", "2028-05-01", "2028-06-01"]),
            ("2028-02-29", ["2028-03-30", "2028-04-30", "2028-05-30", "2028-06-30"]),
            ("2027-03-01", ["2027-03-31", "2027-04-30", "2027-05-31", "2027-06-30"]),
            ("2024-04-30", ["2024-05-30", "2024-06-30", "2024-07-30", "2024-08-30"]),
        ):
            with self.subTest(compra=compra):
                data = self.payload_comercial("100.00", "10.00", 5, data_venda=compra)
                resposta = self.client.post(self.url, data, format="json")
                self.assertEqual(resposta.status_code, 201, resposta.data)
                self.assertEqual([p["vencimento"] for p in resposta.data["parcelas"]], esperado)
                if compra == "2024-04-30":
                    venda = Venda.objects.get(pk=resposta.data["id"])
                    self.assertEqual(venda.parcelas.first().status, "vencida")
                    self.assertGreater(timezone.localtime(venda.pagamentos.get().data_pagamento).date(),
                                       venda.data_venda)

    def test_simulacao_preserva_data_efetiva_apos_meia_noite_em_fortaleza(self):
        data = self.payload_comercial("100.00", "0.00", 3)
        data.pop("data_venda")
        chave = data.pop("chave_idempotencia")
        with timezone.override("America/Fortaleza"), patch(
            "django.utils.timezone.now", return_value=datetime(2027, 2, 1, 2, 59, tzinfo=UTC),
        ):
            plano = self.client.post(self.simulacao, data, format="json").data
        self.assertEqual(plano["data_venda"], "2027-01-31")
        self.assertEqual(plano["primeiro_vencimento"], "2027-03-02")
        with timezone.override("America/Fortaleza"), patch(
            "django.utils.timezone.now", return_value=datetime(2027, 2, 1, 3, 1, tzinfo=UTC),
        ):
            novo_plano = self.client.post(self.simulacao, data, format="json").data
            self.assertEqual(novo_plano["data_venda"], "2027-02-01")
            resposta = self.client.post(self.url, {
                **data, "chave_idempotencia": chave, "data_venda": plano["data_venda"],
                "primeiro_vencimento": plano["primeiro_vencimento"],
            }, format="json")
        self.assertEqual(resposta.status_code, 201, resposta.data)
        self.assertEqual(resposta.data["data_venda"], plano["data_venda"])
        self.assertEqual([p["valor_original"] for p in resposta.data["parcelas"]],
                         ["33.33", "33.33", "33.34"])

    def test_leitura_e_repeticao_da_venda_legada_com_onze_vezes(self):
        primeiro = date(2030, 1, 31)
        linha = {
            "descricao": "Geladeira", "quantidade": 1, "valor_unitario": Decimal("2400.00"),
            "valor_total": Decimal("2400.00"), "observacoes": "",
        }
        chave = uuid4()
        digest = assinatura({
            "cliente": self.cliente.pk, "itens": [linha], "entrada": Decimal("400.00"),
            "parcelas": 10, "primeiro": primeiro, "data": None, "forma": "pix",
            "observacoes": "", "usuario": self.user.pk,
        })
        venda = Venda(
            cliente=self.cliente, data_venda=date(2029, 12, 1), valor_total=Decimal("2400.00"),
            valor_entrada=Decimal("400.00"), valor_financiado=Decimal("2000.00"),
            quantidade_parcelas=10, primeiro_vencimento=primeiro, responsavel=self.user,
            chave_idempotencia=chave, requisicao_hash=digest,
        )
        venda.save(_via_servico=True)
        ItemVenda(venda=venda, **linha).save(_via_servico=True)
        for index in range(10):
            Parcela(venda=venda, numero=index + 1, vencimento=vencimento_mensal(primeiro, index),
                    valor_original=Decimal("200.00")).save(_via_servico=True)
        Pagamento(
            venda=venda, tipo="entrada", valor=Decimal("400.00"), forma_pagamento="pix",
            responsavel=self.user, chave_idempotencia=uuid4(), requisicao_hash=digest,
        ).save(_via_servico=True)
        self.pagar(venda.parcelas.first())
        data = self.payload(quantidade_parcelas=10, primeiro_vencimento=primeiro, chave_idempotencia=chave)
        data.pop("data_venda")
        url = reverse("venda-detail", args=[venda.pk])
        anterior = self.client.get(url).data
        resposta = self.client.post(self.url, data, format="json")
        self.assertEqual(resposta.status_code, 201, resposta.data)
        self.assertEqual(resposta.data, anterior)
        self.assertEqual(resposta.data["total_vezes"], 11)
        self.assertEqual(resposta.data["quantidade_parcelas"], 10)
        self.assertEqual(resposta.data["parcelas_futuras"], 10)
        self.assertEqual(resposta.data["parcelas"][0]["vencimento"], primeiro.isoformat())
        self.assertEqual(resposta.data["parcelas"][0]["valor_pago"], "100.00")
        self.assertEqual(Venda.objects.count(), 1)
        self.assertEqual(Pagamento.objects.count(), 2)
        self.assertEqual(Parcela.objects.count(), 10)
        self.assertEqual(self.client.post(self.url, {**data, "chave_idempotencia": uuid4()},
                                          format="json").status_code, 400)
        outro = get_user_model().objects.create_user(username="outro-operador")
        self.client.force_authenticate(outro)
        self.assertEqual(self.client.post(self.url, data, format="json").status_code, 400)
