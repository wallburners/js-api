async function login(req, res, next) {
  const esm = await import('../loginController.js');
  esm.login(req, res, next);
}
async function loginWithPassword(req, res, next) {
  const esm = await import('../loginController.js');
  esm.loginWithPassword(req, res, next);
}
module.exports.login = login;
module.exports.loginWithPassword = loginWithPassword;

async function findWorkByArtist(req, res, next) {
  const esm = await import('../artistartistIdworksController.js');
  esm.default(req, res, next);
}
module.exports.findWorkByArtist = findWorkByArtist;

async function getArtistById(req, res, next) {
  const esm = await import('../artistidController.js');
  esm.default(req, res, next);
}
module.exports.getArtistById = getArtistById;

async function getExclusiveContent(req, res, next) {
  const esm = await import('../burncontentiddevicePubKeyController.js');
  esm.default(req, res, next);
}
module.exports.getExclusiveContent = getExclusiveContent;

async function getBurnInfo(req, res, next) {
  const esm = await import('../burneditionIdrankController.js');
  esm.default(req, res, next);
}
module.exports.getBurnInfo = getBurnInfo;

async function getBurnInfoById(req, res, next) {
  const esm = await import('../burnidController.js');
  esm.default(req, res, next);
}
module.exports.getBurnInfoById = getBurnInfoById;

async function getBurnInfoByContractAndNFT(req, res, next) {
  const esm = await import('../nftcontractidController.js');
  esm.default(req, res, next);
}
module.exports.getBurnInfoByContractAndNFT = getBurnInfoByContractAndNFT;

async function getERC721Meta(req, res, next) {
  const esm = await import('../erc721metaidController.js');
  esm.default(req, res, next);
}
module.exports.getERC721Meta = getERC721Meta;

async function getContractMetadata(req, res, next) {
  const esm = await import('../metacontractController.js');
  esm.default(req, res, next);
}
module.exports.getContractMetadata = getContractMetadata;

async function getMyBurns(req, res, next) {
  const esm = await import('../myburnsController.js');
  esm.default(req, res, next);
}
module.exports.getMyBurns = getMyBurns;

async function getEditionInfo(req, res, next) {
  const esm = await import('../editionidController.js');
  esm.default(req, res, next);
}
module.exports.getEditionInfo = getEditionInfo;

async function purchaseToken(req, res, next) {
  const esm = await import('../burneditionIdrankpurchasetokenController.js');
  esm.default(req, res, next);
}
module.exports.purchaseToken = purchaseToken;

async function purchaseUnrevealedToken(req, res, next) {
  const esm = await import('../burnpurchasetokenworkIdController.js');
  esm.default(req, res, next);
}
module.exports.purchaseUnrevealedToken = purchaseUnrevealedToken;

async function putOnSale(req, res, next) {
  const esm = await import('../burneditionIdrankputonsaleController.js');
  esm.default(req, res, next);
}
module.exports.putOnSale = putOnSale;

async function stopSale(req, res, next) {
  const esm = await import('../burneditionIdrankstopsaleController.js');
  esm.default(req, res, next);
}
module.exports.stopSale = stopSale;

async function host(req, res, next) {
  const esm = await import('../burnhostidController.js');
  esm.default(req, res, next);
}
module.exports.host = host;

async function changeShowOwner(req, res, next) {
  const esm = await import('../burnshowowneridController.js');
  esm.default(req, res, next);
}
module.exports.changeShowOwner = changeShowOwner;

async function getSignedCopyOffers(req, res, next) {
  const esm = await import('../signedcopyburnIdController.js');
  esm.default(req, res, next);
}
module.exports.getSignedCopyOffers = getSignedCopyOffers;

async function getSignedCopy(req, res, next) {
  const esm = await import('../signedcopyordertxHashController.js');
  esm.getSignedCopy(req, res, next);
}
async function orderSignedCopy(req, res, next) {
  const esm = await import('../signedcopyordertxHashController.js');
  esm.orderSignedCopy(req, res, next);
}
module.exports.orderSignedCopy = orderSignedCopy;
module.exports.getSignedCopy = getSignedCopy;

async function transferStatus(req, res, next) {
  const esm = await import('../burntransferidController.js');
  esm.transferStatus(req, res, next);
}
async function initTransfer(req, res, next) {
  const esm = await import('../burntransferidController.js');
  esm.initTransfer(req, res, next);
}
async function unhost(req, res, next) {
  const esm = await import('../burntransferidController.js');
  esm.unhost(req, res, next);
}
module.exports.transferStatus = transferStatus;
module.exports.initTransfer = initTransfer;
module.exports.unhost = unhost;

async function createCollector(req, res, next) {
  const esm = await import('../collectorController.js');
  esm.default(req, res, next);
}
module.exports.createCollector = createCollector;

async function findWorkByCollector(req, res, next) {
  const esm = await import('../collectorcollectorIdworksController.js');
  esm.default(req, res, next);
}
module.exports.findWorkByCollector = findWorkByCollector;

async function getCollectorById(req, res, next) {
  const esm = await import('../collectoridController.js');
  esm.getCollectorById(req, res, next);
}
async function updateCollector(req, res, next) {
  const esm = await import('../collectoridController.js');
  esm.updateCollector(req, res, next);
}
module.exports.getCollectorById = getCollectorById;
module.exports.updateCollector = updateCollector;

async function addSocialMedia(req, res, next) {
  const esm = await import('../collectoridsocialmediaController.js');
  esm.addSocialMedia(req, res, next);
}
async function deleteSocialMedia(req, res, next) {
  const esm = await import('../collectoridsocialmediaController.js');
  esm.deleteSocialMedia(req, res, next);
}
module.exports.addSocialMedia = addSocialMedia;
module.exports.deleteSocialMedia = deleteSocialMedia;

async function findWorkByCurator(req, res, next) {
  const esm = await import('../curatorcuratorIdworksController.js');
  esm.default(req, res, next);
}
module.exports.findWorkByCurator = findWorkByCurator;

async function getCuratorById(req, res, next) {
  const esm = await import('../curatoridController.js');
  esm.default(req, res, next);
}
module.exports.getCuratorById = getCuratorById;

async function findWorkByTag(req, res, next) {
  const esm = await import('../tagstagworksController.js');
  esm.default(req, res, next);
}
module.exports.findWorkByTag = findWorkByTag;

async function getTagList(req, res, next) {
  const esm = await import('../tagsController.js');
  esm.default(req, res, next);
}
module.exports.getTagList = getTagList;

async function getTagInfo(req, res, next) {
  const esm = await import('../tagstagController.js');
  esm.default(req, res, next);
}
module.exports.getTagInfo = getTagInfo;

async function getWOAById(req, res, next) {
  const esm = await import('../workidController.js');
  esm.getWorkById(req, res, next);
}
async function getWorkByEditionId(req, res, next) {
  const esm = await import('../workidController.js');
  esm.getWorkByEditionId(req, res, next);
}
module.exports.getWOAById = getWOAById;
module.exports.getWorkByEditionId = getWorkByEditionId;

async function registerEmail(req, res, next) {
  const esm = await import('../emailController.js');
  esm.default(req, res, next);
}
module.exports.registerEmail = registerEmail;

async function likeWork(req, res, next) {
  const esm = await import('../workidlikeController.js');
  esm.likeWork(req, res, next);
}
async function unlikeWork(req, res, next) {
  const esm = await import('../workidlikeController.js');
  esm.unlikeWork(req, res, next);
}
async function liked(req, res, next) {
  const esm = await import('../workidlikeController.js');
  esm.liked(req, res, next);
}
module.exports.likeWork = likeWork;
module.exports.unlikeWork = unlikeWork;
module.exports.liked = liked;

async function tagWork(req, res, next) {
  const esm = await import('../workadminidtagstagController.js');
  esm.tagWork(req, res, next);
}
async function untagWork(req, res, next) {
  const esm = await import('../workadminidtagstagController.js');
  esm.untagWork(req, res, next);
}
module.exports.tagWork = tagWork;
module.exports.untagWork = untagWork;

async function qrCode(req, res, next) {
  const esm = await import('../qrController.js');
  esm.default(req, res, next);
}
module.exports.qrCode = qrCode;

async function getChainInfo(req, res, next) {
  const esm = await import('../chainController.js');
  esm.default(req, res, next);
}
module.exports.getChainInfo = getChainInfo;

async function getWorkList(req, res, next) {
  const esm = await import('../worksController.js');
  esm.default(req, res, next);
}
module.exports.getWorkList = getWorkList;

async function getWorkAdmin(req, res, next) {
  const esm = await import('../workadminidController.js');
  esm.getWorkAdmin(req, res, next);
}
async function updateWork(req, res, next) {
  const esm = await import('../workadminidController.js');
  esm.updateWork(req, res, next);
}
module.exports.getWorkAdmin = getWorkAdmin;
module.exports.updateWork = updateWork;

async function createWork(req, res, next) {
  const esm = await import('../workadminController.js');
  esm.default(req, res, next);
}
module.exports.createWork = createWork;

async function updateWorkImg(req, res, next) {
  const esm = await import('../workadminidimgusageController.js');
  esm.default(req, res, next);
}
module.exports.updateWorkImg = updateWorkImg;

async function getArtistList(req, res, next) {
  const esm = await import('../artistsController.js');
  esm.default(req, res, next);
}
module.exports.getArtistList = getArtistList;

async function purchaseTokenSquareUnrevealed(req, res, next) {
  const esm = await import('../purchasesquareController.js');
  esm.purchaseTokenSquareUnrevealed(req, res, next);
}
async function purchaseTokenSquare(req, res, next) {
  const esm = await import('../purchasesquareController.js');
  esm.purchaseTokenSquare(req, res, next);
}
async function squarePayment(req, res, next) {
  const esm = await import('../purchasesquareController.js');
  esm.squarePayment(req, res, next);
}
module.exports.purchaseTokenSquareUnrevealed = purchaseTokenSquareUnrevealed;
module.exports.purchaseTokenSquare = purchaseTokenSquare;
module.exports.squarePayment = squarePayment;

async function getAttachWalletChallenge(req, res, next) {
  const esm = await import('../collectorattachwalletController.js');
  esm.getAttachWalletChallenge(req, res, next);
}
async function attachWallet(req, res, next) {
  const esm = await import('../collectorattachwalletController.js');
  esm.attachWallet(req, res, next);
}
module.exports.attachWallet = attachWallet;
module.exports.getAttachWalletChallenge = getAttachWalletChallenge;

async function attachWalletWithLogin(req, res, next) {
  const esm = await import('../collectorattachwalletwithloginController.js');
  esm.default(req, res, next);
}
module.exports.attachWalletWithLogin = attachWalletWithLogin;

async function mint(req, res, next) {
  const esm = await import('../burneditionIdrankmintController.js');
  esm.default(req, res, next);
}
module.exports.mint = mint;

async function sendValidationEmail(req, res, next) {
  const esm = await import('../collectorsendvalidationemailController.js');
  esm.default(req, res, next);
}
module.exports.sendValidationEmail = sendValidationEmail;

async function sendLostPasswordEmail(req, res, next) {
  const esm = await import('../collectorlostpasswordController.js');
  esm.sendLostPasswordEmail(req, res, next);
}
async function resetPassword(req, res, next) {
  const esm = await import('../collectorlostpasswordController.js');
  esm.resetPassword(req, res, next);
}
module.exports.sendLostPasswordEmail = sendLostPasswordEmail;
module.exports.resetPassword = resetPassword;

async function getAssetList(req, res, next) {
  const esm = await import('../EditionAdminAsset.js');
  esm.getAssetList(req, res, next);
}
async function upsertAsset(req, res, next) {
  const esm = await import('../EditionAdminAsset.js');
  esm.upsertAsset(req, res, next);
}
async function deleteAsset(req, res, next) {
  const esm = await import('../EditionAdminAsset.js');
  esm.deleteAsset(req, res, next);
}
module.exports.getAssetList = getAssetList;
module.exports.upsertAsset = upsertAsset;
module.exports.deleteAsset = deleteAsset;
