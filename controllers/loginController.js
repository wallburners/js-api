async function login(req, res, next) {
  if (req.authInfo && req.authInfo.id === undefined) {
    res.status(403);
    res.send([{ message: 'No user for this wallet' }]);
    next();
  } else {
    res.send({ collectorId: req.authInfo.id, level: req.authInfo.level });
  }
}

export default login;
