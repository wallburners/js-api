const NotFoundError = require('../utils/NotFoundError');

const artworkSvc = require('../services/ArtworkService');

module.exports.getWOAById = async function getWOAById(req, res) {
  const id = req.swagger.params.id.value;
  try {
    const workInfo = await artworkSvc.getArtworkById(id);
    res.send(workInfo);
  } catch (err) {
    if (err instanceof NotFoundError) {
      res.status(400).send({ message: err.message });
      return;
    }
    throw err;
  }
};
