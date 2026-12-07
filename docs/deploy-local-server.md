# Despliegue en un servidor local

Guía general para desplegar MediReservas en un servidor Linux propio, con Docker Compose y un proxy HTTPS como Nginx. No cubre AWS; esa infraestructura se documenta en la rama `cloud`, dentro de `infra/README.md`.

Para ver los valores y comandos concretos del servidor `hanrol-server.duckdns.org`, consulta [`deploy-hanrol-server.md`](deploy-hanrol-server.md).

## Requisitos

- Servidor Linux con Docker Engine y Docker Compose v2.
- Un dominio o subdominio apuntando al servidor.
- HTTPS y un proxy inverso (los ejemplos de rutas de esta guía usan Nginx).
- Acceso al repositorio y a las imágenes publicadas en Docker Hub.
- Recursos suficientes para ejecutar MySQL, Eureka y los microservicios. Revisa los límites de memoria de `compose.prod.yaml`.

## 1. Preparar el backend

Clona el repositorio en una carpeta del servidor y crea `.env` a partir de `.env.example`. Reemplaza las contraseñas de base de datos, `JWT_SECRET` y credenciales del administrador inicial. Configura `DOCKERHUB_USER` y `IMAGE_TAG` según las imágenes que vas a desplegar.

```bash
cp -n .env.example .env
nano .env
chmod 600 .env
```

No sobrescribas un `.env` existente, no compartas sus valores y no lo subas al repositorio.

## 2. Descargar y arrancar servicios

Desde la raíz del repositorio:

```bash
sudo docker compose --env-file .env -f compose.prod.yaml config --quiet
sudo docker compose --env-file .env -f compose.prod.yaml pull
sudo docker compose --env-file .env -f compose.prod.yaml up -d
sudo docker compose --env-file .env -f compose.prod.yaml ps
```

Confirma que MySQL esté `healthy` y los servicios Java estén `Up`. El Gateway está pensado para quedar accesible solo desde el propio servidor en `127.0.0.1:9013`; no publiques MySQL, Eureka ni los puertos internos de los microservicios.

Prueba el Gateway desde el servidor:

```bash
curl -i http://127.0.0.1:9013/actuator/health
```

Para revisar errores de arranque:

```bash
sudo docker compose --env-file .env -f compose.prod.yaml logs --tail=100
```

## 3. Compilar y copiar el frontend

En el equipo de desarrollo, desde `frontend/`, instala dependencias y compila sin definir `VITE_API_URL` si el frontend y el backend compartirán el mismo dominio. Así, las llamadas a la API usan `/api/v3` relativo al dominio.

```bash
npm ci
npm run build
```

Copia el contenido de `frontend/dist/` a la carpeta que servirá el proxy web. Sustituye `<SSH_PORT>`, `<USER>`, `<HOST>` y `<FRONTEND_DIST>` por los datos de tu servidor:

```powershell
scp -P <SSH_PORT> -r .\dist\* <USER>@<HOST>:<FRONTEND_DIST>/
```

Esta versión del frontend usa la ruta base `/MediReservasApp/`; conserva esa ruta pública en el proxy o cambia la configuración `base` de Vite si quieres desplegarlo en otra ruta.

## 4. Configurar el proxy HTTPS

En el bloque `server` HTTPS de Nginx, ajusta el nombre de dominio y la ruta local de los archivos del frontend. Conserva las demás rutas que ya use tu servidor.

```nginx
location ^~ /api/v3/ {
    proxy_pass http://127.0.0.1:9013;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

location ^~ /swagger/ {
    proxy_pass http://127.0.0.1:9013;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
}

location = /MediReservasApp {
    return 301 /MediReservasApp/;
}

location ^~ /MediReservasApp/ {
    alias <FRONTEND_DIST>/;
    index index.html;
}
```

No agregues `try_files` al bloque que usa `alias`: la SPA usa `HashRouter` y sus assets deben servirse directamente. Si el servidor ya tiene una ruta `/api/`, la ubicación más específica `/api/v3/` permite conservarla.

Valida y recarga Nginx:

```bash
sudo nginx -t
sudo systemctl reload nginx
```

## 5. CORS y Swagger

Configura `CORS_ALLOWED_ORIGINS` en `compose.prod.yaml` con los orígenes desde donde se abrirá el frontend. Si se modifica, recrea Gateway:

```bash
sudo docker compose --env-file .env -f compose.prod.yaml up -d --force-recreate gateway
```

Swagger queda disponible en el dominio configurado con estas rutas:

- `/swagger/auth/swagger-ui/index.html`
- `/swagger/users/swagger-ui/index.html`
- `/swagger/doctors/swagger-ui/index.html`
- `/swagger/appointments/swagger-ui/index.html`
- `/swagger/medical-records/swagger-ui/index.html`

Las rutas de Swagger son públicas para lectura. Las llamadas de prueba siguen pasando por la API y sujetas a sus reglas de autenticación y autorización. No publiques directamente los puertos de los microservicios.

## 6. Actualizaciones y verificación

El workflow `backend-images.yml` construye y publica imágenes al hacer push a `main` cuando cambian archivos bajo `backend/`. El CI no actualiza automáticamente los contenedores del servidor. Después de que termine correctamente, ejecuta `pull` y `up -d` (paso 2) en el servidor.

Para una actualización del frontend, vuelve a ejecutar `npm run build` y copia los nuevos archivos al directorio publicado. Si cambiaste Nginx, valida la configuración antes de recargarla.

Verifica en el navegador:

- Frontend: `https://<DOMAIN>/MediReservasApp/`
- API: `https://<DOMAIN>/api/v3/`
- Swagger UI: `https://<DOMAIN>/swagger/doctors/swagger-ui/index.html`

La configuración del backend AWS es independiente de este despliegue local; sus bases de datos y servicios no comparten estado automáticamente.
