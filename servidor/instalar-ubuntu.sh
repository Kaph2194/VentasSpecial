#!/usr/bin/env bash
# =====================================================================
# VENTAS (Special Car) — instalador para un servidor Ubuntu/Debian
# ---------------------------------------------------------------------
# Publica la app de seguimiento comercial en un subdominio con HTTPS,
# p. ej. https://ventas.specialcar.com.co, y la mantiene al día con GitHub.
#
# Uso (en la terminal del servidor, p. ej. la consola web https://IP:9090):
#   curl -fsSL https://raw.githubusercontent.com/Kaph2194/VentasSpecial/main/servidor/instalar-ubuntu.sh | sudo bash -s -- ventas.specialcar.com.co
#
# Qué hace (y qué NO toca):
#   - Descarga la app desde GitHub a /opt/ventas y publica solo los archivos
#     de la página en /var/www/ventas (sin .git, sin el código del backend).
#   - Crea el servicio "ventas-actualizar" que cada 5 minutos trae los cambios
#     de GitHub (lo que se suba al repositorio aparece solo en el servidor).
#   - Servidor web:
#       * si ya hay nginx  -> agrega SOLO un sitio nuevo para el subdominio
#       * si ya hay apache -> agrega SOLO un sitio nuevo para el subdominio
#       * si no hay ninguno -> instala Caddy (HTTPS automático)
#     Las demás páginas del servidor (p. ej. el digiturno) no se modifican.
#   - Certificado HTTPS gratuito de Let's Encrypt (se renueva solo).
#   - Puede ejecutarse varias veces: actualiza sin duplicar nada.
# =====================================================================
set -euo pipefail

DOMINIO="${1:-ventas.specialcar.com.co}"
CORREO="${2:-directortransporte@specialcar.com.co}"   # aviso de Let's Encrypt si el certificado falla
REPO="https://github.com/Kaph2194/VentasSpecial.git"
RAMA="main"
DIR="/opt/ventas"
WEB="/var/www/ventas"

verde() { printf '\033[1;32m%s\033[0m\n' "$*"; }
amar()  { printf '\033[1;33m%s\033[0m\n' "$*"; }
rojo()  { printf '\033[1;31m%s\033[0m\n' "$*"; }
paso()  { printf '\n\033[1;34m==> %s\033[0m\n' "$*"; }

[ "$(id -u)" -eq 0 ] || { rojo "Ejecute con sudo:  curl -fsSL … | sudo bash -s -- $DOMINIO"; exit 1; }
[[ "$DOMINIO" =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$ ]] || { rojo "Dominio no válido: $DOMINIO"; exit 1; }
command -v apt-get >/dev/null || { rojo "Este instalador es para Ubuntu/Debian (apt)."; exit 1; }

instalar() {  # instala paquetes solo si faltan
  local faltan=()
  for p in "$@"; do dpkg -s "$p" >/dev/null 2>&1 || faltan+=("$p"); done
  if [ "${#faltan[@]}" -gt 0 ]; then
    echo "Instalando: ${faltan[*]}"
    DEBIAN_FRONTEND=noninteractive apt-get update -qq
    DEBIAN_FRONTEND=noninteractive apt-get install -y -qq "${faltan[@]}" >/dev/null
  fi
}

# ---------------------------------------------------------------------
paso "1/5 Herramientas básicas"
instalar git rsync curl ca-certificates

# ---------------------------------------------------------------------
paso "2/5 Descargando la app desde GitHub"
mkdir -p "$DIR" "$WEB"
cat > "$DIR/actualizar.sh" <<EOF
#!/usr/bin/env bash
# Trae la última versión de GitHub y publica solo los archivos de la página.
set -euo pipefail
if [ ! -d "$DIR/repo/.git" ]; then
  git clone -q --depth 1 -b "$RAMA" "$REPO" "$DIR/repo"
else
  git -C "$DIR/repo" fetch -q --depth 1 origin "$RAMA"
  git -C "$DIR/repo" reset -q --hard "origin/$RAMA"
fi
rsync -a --delete \\
  --exclude '.git*' --exclude 'apps-script/' --exclude 'servidor/' --exclude 'tests/' \\
  --exclude '*.md' --exclude '.devcontainer/' --exclude '.vscode/' \\
  "$DIR/repo/" "$WEB/"
chmod -R a+rX "$WEB"
EOF
chmod 755 "$DIR/actualizar.sh"
"$DIR/actualizar.sh"
[ -f "$WEB/index.html" ] || { rojo "No se pudo descargar la app (revise la conexión a github.com)."; exit 1; }
echo "App publicada en $WEB"

cat > /etc/systemd/system/ventas-actualizar.service <<EOF
[Unit]
Description=Ventas Special Car: trae la última versión desde GitHub
After=network-online.target
Wants=network-online.target
[Service]
Type=oneshot
ExecStart=$DIR/actualizar.sh
EOF
cat > /etc/systemd/system/ventas-actualizar.timer <<'EOF'
[Unit]
Description=Ventas Special Car: actualizar cada 5 minutos
[Timer]
OnBootSec=2min
OnUnitActiveSec=5min
[Install]
WantedBy=timers.target
EOF
systemctl daemon-reload
systemctl enable --now ventas-actualizar.timer >/dev/null
echo "Actualización automática desde GitHub: cada 5 minutos"

# ---------------------------------------------------------------------
paso "3/5 Revisando el DNS de $DOMINIO"
IP_PUB="$(curl -fsS4 --max-time 8 https://api.ipify.org 2>/dev/null || curl -fsS4 --max-time 8 https://ifconfig.me 2>/dev/null || true)"
IP_DNS="$(getent ahostsv4 "$DOMINIO" 2>/dev/null | awk 'NR==1{print $1}' || true)"
echo "IP pública de este servidor: ${IP_PUB:-desconocida}"
echo "IP a la que apunta $DOMINIO: ${IP_DNS:-(todavía no existe el registro)}"
DNS_OK=0
if [ -n "$IP_PUB" ] && [ "$IP_DNS" = "$IP_PUB" ]; then DNS_OK=1; fi
DETRAS_NAT=1
for ip in $(hostname -I); do if [ "$ip" = "$IP_PUB" ]; then DETRAS_NAT=0; fi; done
IP_LOCAL="$(hostname -I | awk '{print $1}')"

# ---------------------------------------------------------------------
paso "4/5 Servidor web"
activo()  { systemctl is-active --quiet "$1" 2>/dev/null; }
ocupado() { ss -ltnH "sport = :$1" 2>/dev/null | grep -q .; }
MODO=""
if activo nginx; then MODO=nginx
elif activo apache2; then MODO=apache
elif activo caddy; then MODO=caddy
elif ocupado 80 || ocupado 443; then
  rojo "Los puertos 80/443 los usa otro programa que este instalador no reconoce:"
  ss -ltnp 2>/dev/null | grep -E ':(80|443)\s' || true
  rojo "No se tocó nada del servidor web. Envíe esta salida para adaptar la instalación."
  exit 1
else MODO=caddy-nuevo
fi
echo "Modo: $MODO"

CERT_OK=0
case "$MODO" in
  nginx)
    mkdir -p /etc/nginx/sites-available /etc/nginx/sites-enabled
    CONF="/etc/nginx/sites-available/ventas-$DOMINIO"
    if [ ! -f "$CONF" ]; then
      cat > "$CONF" <<EOF
# Ventas Special Car — creado por servidor/instalar-ubuntu.sh
server {
    listen 80;
    listen [::]:80;
    server_name $DOMINIO;
    root $WEB;
    index index.html;
    location / { try_files \$uri \$uri/ /index.html; }
    location ~* \.(js|css)\$ { add_header Cache-Control "no-cache"; }
    location ~* \.(png|jpg|jpeg|svg|ico|webp)\$ { expires 7d; }
    add_header X-Content-Type-Options nosniff;
    add_header Referrer-Policy strict-origin-when-cross-origin;
}
EOF
      ln -sf "$CONF" "/etc/nginx/sites-enabled/ventas-$DOMINIO"
    fi
    if ! nginx -t >/dev/null 2>&1; then
      rojo "nginx -t falló; se retira el sitio nuevo y nginx queda como estaba."
      rm -f "/etc/nginx/sites-enabled/ventas-$DOMINIO" "$CONF"; nginx -t || true; exit 1
    fi
    systemctl reload nginx
    if [ "$DNS_OK" = 1 ]; then
      instalar certbot python3-certbot-nginx
      if certbot --nginx -d "$DOMINIO" --non-interactive --agree-tos -m "$CORREO" --redirect --keep-until-expiring; then CERT_OK=1; fi
    fi
    ;;
  apache)
    CONF="/etc/apache2/sites-available/ventas-$DOMINIO.conf"
    if [ ! -f "$CONF" ]; then
      cat > "$CONF" <<EOF
# Ventas Special Car — creado por servidor/instalar-ubuntu.sh
<VirtualHost *:80>
    ServerName $DOMINIO
    DocumentRoot $WEB
    <Directory $WEB>
        Options -Indexes
        AllowOverride None
        Require all granted
    </Directory>
</VirtualHost>
EOF
      a2ensite -q "ventas-$DOMINIO" >/dev/null
    fi
    if ! apache2ctl configtest >/dev/null 2>&1; then
      rojo "apache configtest falló; se retira el sitio nuevo y apache queda como estaba."
      a2dissite -q "ventas-$DOMINIO" >/dev/null 2>&1 || true; rm -f "$CONF"; apache2ctl configtest || true; exit 1
    fi
    systemctl reload apache2
    if [ "$DNS_OK" = 1 ]; then
      instalar certbot python3-certbot-apache
      if certbot --apache -d "$DOMINIO" --non-interactive --agree-tos -m "$CORREO" --redirect --keep-until-expiring; then CERT_OK=1; fi
    fi
    ;;
  caddy|caddy-nuevo)
    if [ "$MODO" = caddy-nuevo ]; then
      echo "Instalando Caddy (servidor web con HTTPS automático)…"
      instalar debian-keyring debian-archive-keyring apt-transport-https gnupg
      curl -fsSL 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor --yes -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
      curl -fsSL 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' > /etc/apt/sources.list.d/caddy-stable.list
      instalar caddy
      mkdir -p /etc/caddy/sitios
      # Caddyfile propio: solo importa los sitios de /etc/caddy/sitios
      if ! grep -q 'import /etc/caddy/sitios/' /etc/caddy/Caddyfile 2>/dev/null; then
        printf '{\n\temail %s\n}\n\nimport /etc/caddy/sitios/*.caddy\n' "$CORREO" > /etc/caddy/Caddyfile
      fi
    else
      grep -q 'import /etc/caddy/sitios/' /etc/caddy/Caddyfile || printf '\nimport /etc/caddy/sitios/*.caddy\n' >> /etc/caddy/Caddyfile
    fi
    mkdir -p /etc/caddy/sitios
    cat > "/etc/caddy/sitios/ventas-$DOMINIO.caddy" <<EOF
# Ventas Special Car — creado por servidor/instalar-ubuntu.sh
$DOMINIO {
	root * $WEB
	encode gzip
	try_files {path} /index.html
	file_server
	header {
		X-Content-Type-Options nosniff
		Referrer-Policy strict-origin-when-cross-origin
	}
	@codigo path *.js *.css
	header @codigo Cache-Control "no-cache"
}
EOF
    if ! caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1; then
      rojo "La configuración de Caddy no es válida:"; caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile || true; exit 1
    fi
    systemctl enable caddy >/dev/null 2>&1 || true
    systemctl reload caddy 2>/dev/null || systemctl restart caddy
    # Caddy pide el certificado solo; se comprueba si ya responde por HTTPS
    if [ "$DNS_OK" = 1 ]; then
      for _ in $(seq 1 30); do
        if curl -fsS --max-time 5 --resolve "$DOMINIO:443:127.0.0.1" "https://$DOMINIO/" -o /dev/null 2>/dev/null; then CERT_OK=1; break; fi
        sleep 2
      done
    fi
    ;;
esac

# ---------------------------------------------------------------------
paso "5/5 Firewall"
if command -v ufw >/dev/null && ufw status 2>/dev/null | grep -q "Status: active"; then
  ufw allow 80/tcp  >/dev/null
  ufw allow 443/tcp >/dev/null
  echo "ufw: puertos 80 y 443 abiertos (necesarios para el subdominio y el certificado)."
else
  echo "ufw no está activo: no hay nada que abrir en este servidor."
fi

# ---------------------------------------------------------------------
NOMBRE="${DOMINIO%.specialcar.com.co}"
echo
verde "================================================================"
if [ "$CERT_OK" = 1 ]; then
  verde " ✅ LISTO: https://$DOMINIO"
  verde "================================================================"
  echo " La app se actualiza sola desde GitHub cada 5 minutos."
else
  amar " ⏳ La app quedó instalada; falta que el subdominio llegue a este servidor."
  verde "================================================================"
  echo
  echo " 1) En Vercel → Domains → specialcar.com.co → DNS Records → Add:"
  echo "      Name:  $NOMBRE"
  echo "      Type:  A"
  echo "      Value: ${IP_PUB:-<IP pública de la oficina/servidor>}"
  echo "      TTL:   60"
  if [ "$DETRAS_NAT" = 1 ]; then
    echo
    echo " 2) Este servidor está detrás de un router (su IP local es $IP_LOCAL)."
    echo "    En el router de la oficina reenvíe (port forwarding) los puertos"
    echo "    TCP 80 y 443 hacia $IP_LOCAL."
    echo "    Si el proveedor de internet cambia la IP pública, el registro A debe actualizarse."
  fi
  echo
  echo " 3) Cuando el registro exista, vuelva a pegar el mismo comando de instalación:"
  echo "    curl -fsSL https://raw.githubusercontent.com/Kaph2194/VentasSpecial/main/servidor/instalar-ubuntu.sh | sudo bash -s -- $DOMINIO"
  case "$MODO" in caddy|caddy-nuevo) echo "    (Con Caddy el certificado se pide solo en cuanto el DNS y los puertos estén listos.)";; esac
fi
echo
echo " Comandos útiles:"
echo "   sudo $DIR/actualizar.sh            # traer ya la última versión de GitHub"
echo "   systemctl list-timers ventas-actualizar.timer"
echo "   journalctl -u ventas-actualizar -n 20"
