const NotFoundError = require('../utils/NotFoundError');

const assetSvc = require('../services/AssetService');

module.exports.getExclusiveContent = async function getExclusiveContent(
  req,
  res,
) {
  const burnId = req.swagger.params.id.value;
  const pubKey = req.swagger.params.devicePubKey.value;
  try {
    const exclContent = await assetSvc.getExclusiveContent(burnId, pubKey);
    res.status(200).send(exclContent);
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(404).send({ message: `No content for ${burnId}/${pubKey}` });
      return;
    }
    throw err;
  }
};
