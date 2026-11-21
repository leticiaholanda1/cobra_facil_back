"""Integração opt-in: executar pelo runner Django, com PostgreSQL isolado."""
from datetime import date
import os
from pathlib import Path
import subprocess
from uuid import uuid4

from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import LiveServerTestCase
from apps.clientes.models import Cliente
from apps.financeiro.services import registrar_pagamento
from apps.vendas.services import cancelar_venda, registrar_venda


# Conexões das threads HTTP devem fechar antes da remoção do banco de testes.
settings.DATABASES['default']['CONN_MAX_AGE'] = 0


class ClientesBrowserTests(LiveServerTestCase):
    def test_clientes_real_api(self):
        user = get_user_model().objects.create_user(
            username='operador-browser', password='senha-browser-test-isolado',
        )
        for i in range(1, 27):
            Cliente.objects.create(
                id=i, nome=f'Cliente {i:02}', telefone='85999990000',
                cpf='52998224725' if i == 1 else None,
            )
        # IDs determinísticos para as asserções do navegador, sem tocar no banco principal.
        from django.db import connection
        with connection.cursor() as cursor:
            cursor.execute("SELECT setval(pg_get_serial_sequence('clientes_cliente', 'id'), 26)")
        venda = registrar_venda(
            cliente_id=1, itens=[{'descricao': 'Produto teste', 'quantidade': 1, 'valor_unitario': '1000.00'}],
            valor_entrada='100.00', forma_entrada='pix', quantidade_parcelas=3,
            data_venda=date(2030, 11, 10), usuario=user, chave_idempotencia=uuid4(),
        )
        registrar_pagamento(
            parcela_id=venda.parcelas.order_by('numero').first().pk, valor='100.00',
            forma_pagamento='pix', usuario=user, chave_idempotencia=uuid4(),
        )
        cancelada = registrar_venda(
            cliente_id=1, itens=[{'descricao': 'Cancelado', 'quantidade': 1, 'valor_unitario': '70.00'}],
            valor_entrada='0.00', quantidade_parcelas=1, data_venda=date(2030, 11, 10),
            usuario=user, chave_idempotencia=uuid4(),
        )
        cancelar_venda(venda_id=cancelada.pk, usuario=user, motivo='Teste de resumo')
        frontend = Path(__file__).resolve().parents[1]
        result = subprocess.run(
            ['npm', 'run', 'test:clientes'], cwd=frontend,
            env={**os.environ, 'COBRA_TEST_API': self.live_server_url,
                 'COBRA_TEST_USER': user.username, 'COBRA_TEST_PASSWORD': 'senha-browser-test-isolado'},
            capture_output=True, text=True, timeout=180,
        )
        self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
