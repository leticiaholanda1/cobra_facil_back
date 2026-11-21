"""Exercita Vendas no navegador com Django, sessão, CSRF e banco de testes."""
from datetime import date
from decimal import Decimal
import os
from pathlib import Path
import subprocess

from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import LiveServerTestCase

from apps.clientes.models import Cliente
from apps.vendas.models import Venda


settings.DATABASES["default"]["CONN_MAX_AGE"] = 0


class VendasBrowserTests(LiveServerTestCase):
    def test_vendas_real_api(self):
        user = get_user_model().objects.create_user(
            username="operador-vendas", password="senha-vendas-test-isolado",
        )
        cliente = Cliente.objects.create(nome="Cliente Integração", telefone="85999990000")
        result = subprocess.run(
            ["node", "tests/vendas.browser.mjs"],
            cwd=Path(__file__).resolve().parents[1],
            env={
                **os.environ,
                "COBRA_TEST_API": self.live_server_url,
                "COBRA_TEST_USER": user.username,
                "COBRA_TEST_PASSWORD": "senha-vendas-test-isolado",
                "COBRA_TEST_CLIENTE": str(cliente.pk),
            },
            capture_output=True, text=True, timeout=100,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        venda = Venda.objects.get(cliente=cliente, status=Venda.Status.CANCELADA)
        self.assertEqual(venda.status, Venda.Status.CANCELADA)
        self.assertEqual(venda.motivo_cancelamento, "Teste integrado")
        self.assertEqual(
            [(str(p.valor_original), p.vencimento.isoformat())
             for p in venda.parcelas.order_by("numero")],
            [("33.33", "2028-01-31"), ("33.33", "2028-02-29"), ("33.34", "2028-03-31")],
        )

        crediario = Venda.objects.get(cliente=cliente, status=Venda.Status.ATIVA)
        self.assertEqual(Venda.objects.filter(cliente=cliente).count(), 2)
        self.assertEqual(crediario.data_venda, date(2027, 1, 31))
        self.assertEqual(crediario.total_vezes, 10)
        self.assertEqual(crediario.parcelas_futuras, 9)
        self.assertEqual(crediario.observacoes, "Conferir plano com entrada")
        entrada = crediario.pagamentos.get()
        self.assertEqual((entrada.tipo, entrada.valor, entrada.forma_pagamento),
                         ("entrada", Decimal("600.00"), "pix"))
        self.assertEqual(list(crediario.parcelas.order_by("numero").values_list(
            "vencimento", "valor_original",
        )), [(date(2027, mes, 2), Decimal("600.00")) for mes in range(3, 12)])
