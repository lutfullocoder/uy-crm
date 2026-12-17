# Frontend yig'iladi va nginx bilan birga beriladi (bitta domen: frontend + /api).
# Build konteksti — repo ildizi (docker-compose.prod.yml).
FROM node:22-alpine AS build
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM nginx:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
# ${SERVER_NAME} ishga tushganda envsubst bilan qo'yiladi (nginx rasmiy image'i templates/ ni o'qiydi)
COPY deploy/nginx/nginx.conf.template /etc/nginx/templates/default.conf.template
# Umumiy proksi (Caddy) ortidagi rejim: docker-compose.proxy.yml NGINX_ENVSUBST_TEMPLATE_DIR ni shu papkaga o'tkazadi.
# Sukut bo'yicha (asosiy kompaniya) yuqoridagi HTTPS shablon ishlatiladi — bu fayl o'qilmaydi.
COPY deploy/nginx/nginx.proxy.conf.template /etc/nginx/templates-proxy/default.conf.template
COPY deploy/nginx/hide-dup-headers.inc /etc/nginx/conf.d/hide-dup-headers.inc
