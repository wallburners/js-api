# Node image
FROM node:current-alpine
# Install the packages
RUN mkdir /app
WORKDIR /app
COPY Wallburners.json config.js index.js package.json /app/
COPY api/ /app/api/
COPY controllers/ /app/controllers/
COPY services/ /app/services/
COPY utils/ /app/utils/
RUN find /app/ -type f -exec chmod a-x {} \; 
RUN npm install --legacy-peer-deps --production

ENTRYPOINT ["node", "index.js"]
