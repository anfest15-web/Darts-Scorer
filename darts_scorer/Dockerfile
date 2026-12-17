FROM ghcr.io/home-assistant/base:latest
RUN apk add --no-cache nodejs openssl
COPY server.js index.html run.sh /app/
RUN chmod a+x /app/run.sh
CMD [ "/app/run.sh" ]
