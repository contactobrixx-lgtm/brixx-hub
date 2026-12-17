# Métricas

Lectura web (cuenta personal): en `instagram.com/<handle>/`, listar enlaces `/p/...`, y por cada uno leer `og:description` ("N likes, M comments"). Con la sesión abierta del usuario en Chrome. Mapear al `n` del post (el primer enlace es el más nuevo).

Graph API (cuenta profesional): `GET /{ig-media-id}/insights?metric=reach,saved,shares,likes,comments`. Requiere cuenta profesional + página de Facebook + token de larga duración que gestiona el cliente. Servicio mínimo: función serverless con el token como variable de entorno que devuelve JSON `{n:{reach,likes,comments,saves,shares}}`; el panel lo consume con fetch y reemplaza el snapshot. Pendiente de construir (ver CHANGELOG cuando exista).
