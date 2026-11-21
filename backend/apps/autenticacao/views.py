"""Session endpoints. Django's CSRF middleware also protects anonymous login."""
import json

from django.contrib.auth import authenticate, login, logout
from django.http import JsonResponse
from django.middleware.csrf import get_token
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect
from django.views.decorators.http import require_GET, require_POST


def csrf_failure(request, reason=''):
    return JsonResponse({'detail': 'Verificação de segurança expirada ou inválida. Tente novamente.'}, status=403)


def user_data(user):
    return {'id': user.pk, 'username': user.get_username()}


@never_cache
@require_GET
def csrf(request):
    return JsonResponse({'csrfToken': get_token(request)})


@never_cache
@require_POST
@csrf_protect
def sign_in(request):
    try:
        data = json.loads(request.body)
    except (ValueError, UnicodeDecodeError):
        return JsonResponse({'detail': 'Informe usuário e senha.'}, status=400)
    if not isinstance(data, dict) or any(
        not isinstance(data.get(field), str) or not data[field]
        for field in ('username', 'password')
    ):
        return JsonResponse({'detail': 'Informe usuário e senha.'}, status=400)
    user = authenticate(request, username=data['username'], password=data['password'])
    if user is None or not user.is_active:
        return JsonResponse({'detail': 'Usuário ou senha inválidos.'}, status=401)
    login(request, user)
    # Login rotates CSRF. Return the new token for clients on another origin.
    return JsonResponse({'user': user_data(user), 'csrfToken': get_token(request)})


@never_cache
@require_POST
@csrf_protect
def sign_out(request):
    # Idempotent, including sessions that have already expired.
    logout(request)
    return JsonResponse({'detail': 'Sessão encerrada.'})


@never_cache
@require_GET
def me(request):
    if not request.user.is_authenticated:
        return JsonResponse({'detail': 'Autenticação necessária.'}, status=401)
    return JsonResponse({'user': user_data(request.user)})
