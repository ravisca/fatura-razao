# Deploy no seu VPS

App: **Razão** — upload de fatura Itaú (PDF) → preview + CSV. Sem login, sem persistência
de dados (cada PDF é processado em memória e descartado ao final da resposta).

## 1. Pré-requisitos no VPS

```bash
# Docker + Compose (Ubuntu/Debian)
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER   # relogue depois disso
docker compose version          # confirma que o plugin compose está disponível
```

## 2. Enviar o projeto para o servidor

Na sua máquina, dentro da pasta do projeto:

```bash
cd C:\Mod\Scripts\FinancasFaturas\webapp
# ajuste usuario@ip-do-vps e o caminho de destino
scp -r . usuario@SEU_VPS:/opt/fatura-razao
```

(ou, se preferir, suba isso para um repositório git privado e dê `git clone` no VPS —
mais fácil de atualizar depois com `git pull`.)

## 3. Subir o container

No VPS:

```bash
cd /opt/fatura-razao
docker compose up -d --build
```

Isso builda a imagem (frontend + backend juntos) e sobe o serviço `fatura-razao`
escutando em `127.0.0.1:8080` do próprio VPS (mapeado do `8000` interno do container).

Teste local no servidor:

```bash
curl http://localhost:8080/api/health
# {"status":"ok"}
```

## 4. Expor com domínio + HTTPS

O container **não** deve ficar exposto direto na internet sem TLS. Use um reverse proxy
na frente. Duas opções — escolha uma:

### Opção A — Caddy (mais simples, HTTPS automático)

```bash
sudo apt install -y caddy   # ou veja https://caddyserver.com/docs/install
```

`/etc/caddy/Caddyfile`:

```
fatura.seudominio.com {
    reverse_proxy 127.0.0.1:8080
}
```

```bash
sudo systemctl reload caddy
```

Pronto — Caddy emite e renova o certificado Let's Encrypt sozinho.

### Opção B — Nginx (se já usa Nginx pra outras coisas)

`/etc/nginx/sites-available/fatura-razao`:

```nginx
server {
    listen 80;
    server_name fatura.seudominio.com;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        client_max_body_size 25m;   # a fatura em PDF pode chegar a alguns MB
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/fatura-razao /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d fatura.seudominio.com   # HTTPS via Certbot
```

Lembre do `client_max_body_size` — o backend aceita até 20 MB de PDF; sem esse ajuste
o Nginx corta uploads maiores que 1 MB por padrão.

## 5. Atualizando depois de mudanças

```bash
cd /opt/fatura-razao
git pull   # ou reenvie os arquivos via scp
docker compose up -d --build
```

## 6. Sobre segurança (leia antes de divulgar o link)

Você optou por **sem autenticação**. Isso significa que qualquer pessoa com a URL
consegue enviar um PDF e ver os lançamentos extraídos na tela (nada fica salvo, mas
os dados aparecem na resposta enquanto a página está aberta). Se em algum momento quiser
adicionar uma trava simples, dá pra colocar autenticação básica direto no Caddy/Nginx
(`basicauth` no Caddy, ou `auth_basic` no Nginx) sem tocar no código — é só avisar.
