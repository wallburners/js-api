import burnSvc from '../../services/BurnService.js';
import artworkSvc from '../../services/ArtworkService.js';
import editionSvc from '../../services/EditionService.js';

const wbCId = 1;

async function createBurnToReveal(burnCount = 1) {
  const workId = await artworkSvc.createArtwork({
    name: 'Artwork to be revealed',
    rawdescription: { en: 'Work to be revealed' },
    timestamp: new Date('2022-01-01').getTime() / 1000,
    contractid: wbCId,
    revealtimestamp: new Date('2122-01-01').getTime() / 1000,
  });
  const editionId = await editionSvc.createEdition({
    artworkId: workId,
    description: { en: 'edition to reveal' },
  });
  const createBurns = [];
  const createUnrevealedBurns = [];
  for (let i = 0; i < burnCount; i++) {
    createBurns.push(burnSvc.createBurn(editionId));
    createUnrevealedBurns.push(burnSvc.createUnrevealedBurn(wbCId, workId));
  }
  const ranks = await Promise.all(createBurns);
  const nftIds = await Promise.all(createUnrevealedBurns);
  return {
    workId,
    editionId,
    ranks,
    nftIds,
  };
}

export default createBurnToReveal;
