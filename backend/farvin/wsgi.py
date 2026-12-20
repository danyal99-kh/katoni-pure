"""
WSGI config for KATONI PURE (internal package name kept as ``farvin``).
"""

import os

from django.core.wsgi import get_wsgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "farvin.settings")

application = get_wsgi_application()