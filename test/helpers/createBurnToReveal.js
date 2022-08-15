import burnSvc from '../../services/BurnService.js';
import artworkSvc from '../../services/ArtworkService.js';
import editionSvc from '../../services/EditionService.js';

const wbCId = 1;

async function createBurnToReveal(burnCount = 1, workParam = {}) {
  const workId = await artworkSvc.createArtwork({
    name: 'Artwork to be revealed',
    rawdescription: { en: 'Work to be revealed' },
    timestamp: new Date('2022-01-01').getTime() / 1000,
    contractid: wbCId,
    revealtimestamp: new Date('2122-01-01').getTime() / 1000,
    prerevealprice: '3000000000000',
    ...workParam,
  });
  const contractId = workParam?.contractid ?? wbCId;
  const editionId = await editionSvc.createEdition({
    artworkId: workId,
    description: { en: 'edition to reveal' },
  });
  //  Running in // does not work because we attribute nftIds with a select
  // => it leads to duplicate entries on primary key.
  const ranks = [];
  const nftIds = [];
  for (let i = 0; i < burnCount; i++) {
    // eslint-disable-next-line no-await-in-loop
    ranks.push(await burnSvc.createBurn(editionId));
    // eslint-disable-next-line no-await-in-loop
    nftIds.push(await burnSvc.createUnrevealedBurn(contractId, workId));
  }
  return {
    workId,
    editionId,
    ranks,
    nftIds,
  };
}

export default createBurnToReveal;
