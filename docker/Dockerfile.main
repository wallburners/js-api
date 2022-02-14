# Node image
FROM node:current-alpine3.14
# Install the packages
RUN mkdir /app
RUN for d in exclusive private img/collector img/edition img/artist \
         img/curator img/artwork img/tag private/1 private/2 private/3; do \
      mkdir -p /app/sample-assets/$d; \
    done
WORKDIR /app
COPY Wallburners.json config.js index.js package.json /app/
COPY api/ /app/api/
COPY controllers/ /app/controllers/
COPY services/ /app/services/
COPY utils/ /app/utils/
COPY scripts/ /app/scripts/
COPY models/ /app/models/
COPY resources/ /app/resources/
COPY sample-assets/ /app/sample-assets/
RUN find /app/ -type f -exec chmod a-x {} \; 
RUN apk add git
RUN apk add ffmpeg
RUN apk add wkhtmltopdf
RUN npm install --legacy-peer-deps --production
ENV NODE_OPTIONS=--openssl-legacy-provider

ENTRYPOINT ["node", "index.js"]
