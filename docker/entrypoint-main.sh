#!/bin/sh
for d in exclusive private img/collector img/edition img/artist \
         img/curator img/artwork img/tag private/1 private/2 private/3; do \
  mkdir -p $ASSEY_FOLDER/$d; \
done
node index.js
