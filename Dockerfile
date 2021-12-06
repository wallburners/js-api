# Node image
FROM node:current-alpine
# Install the packages
RUN mkdir /app
RUN mkdir -p /app/sample-assets/{exclusive,private,img}
RUN mkdir -p /app/sample-assets/img/{collector,edition,artist,gallery,artwork}
RUN mkdir -p /app/sample-assets/private/{1,2,3}
WORKDIR /app
COPY Wallburners.json config.js index.js package.json /app/
COPY api/ /app/api/
COPY controllers/ /app/controllers/
COPY services/ /app/services/
COPY utils/ /app/utils/
COPY scripts/ /app/scripts/
COPY models/ /app/models/
COPY sample-assets/private/1 /app/sample-assets/private/1
COPY sample-assets/private/2 /app/sample-assets/private/2
COPY sample-assets/private/3 /app/sample-assets/private/3
RUN find /app/ -type f -exec chmod a-x {} \; 
RUN apk add git
RUN npm install --legacy-peer-deps --production
ENV NODE_OPTIONS=--openssl-legacy-provider

ENTRYPOINT ["node", "index.js"]
