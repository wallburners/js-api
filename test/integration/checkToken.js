import assert from 'assert';
import fs from 'fs';
import path from 'path';

import config from '../../config.js';
import { Contract } from '../../utils/ethers.js';

const abi = [
  {
    inputs: [
      {
        internalType: 'uint256',
        name: 'tokenId',
        type: 'uint256',
      },
      {
        internalType: 'uint256',
        name: 'price',
        type: 'uint256',
      },
      {
        internalType: 'address',
        name: 'owner',
        type: 'address',
      },
    ],
    name: 'getKeccak',
    outputs: [
      {
        internalType: 'bytes32',
        name: '',
        type: 'bytes32',
      },
    ],
    stateMutability: 'pure',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'uint256',
        name: 'tokenId',
        type: 'uint256',
      },
      {
        internalType: 'uint256',
        name: 'price',
        type: 'uint256',
      },
      {
        internalType: 'address',
        name: 'owner',
        type: 'address',
      },
      {
        internalType: 'address',
        name: 'buyer',
        type: 'address',
      },
      {
        internalType: 'uint256',
        name: 'deadline',
        type: 'uint256',
      },
      {
        internalType: 'uint256',
        name: 'cutAmount',
        type: 'uint256',
      },
      {
        internalType: 'address',
        name: 'cutAccount',
        type: 'address',
      },
      {
        internalType: 'bytes',
        name: 'signature',
        type: 'bytes',
      },
      {
        internalType: 'bytes32',
        name: 'domainSeparator',
        type: 'bytes32',
      },
    ],
    name: 'getSigner',
    outputs: [
      {
        internalType: 'address',
        name: '',
        type: 'address',
      },
    ],
    stateMutability: 'pure',
    type: 'function',
  },
  {
    inputs: [
      {
        internalType: 'uint256',
        name: 'tokenId',
        type: 'uint256',
      },
      {
        internalType: 'uint256',
        name: 'price',
        type: 'uint256',
      },
      {
        internalType: 'address',
        name: 'owner',
        type: 'address',
      },
      {
        internalType: 'address',
        name: 'buyer',
        type: 'address',
      },
      {
        internalType: 'uint256',
        name: 'deadline',
        type: 'uint256',
      },
      {
        internalType: 'uint256',
        name: 'cutAmount',
        type: 'uint256',
      },
      {
        internalType: 'address',
        name: 'cutAccount',
        type: 'address',
      },
    ],
    name: 'getStructHash',
    outputs: [
      {
        internalType: 'bytes32',
        name: '',
        type: 'bytes32',
      },
    ],
    stateMutability: 'pure',
    type: 'function',
  },
];
const vs = path.join('/var', 'share');
const address = fs.readFileSync(
  path.join(vs, 'checkTokenTest.addr'),
  { encoding: 'utf-8' },
);
const contract = await Contract.create('http://localhost:8545', abi, address);

describe('Recovering burn_op', () => {
  it('Same simple hash', async () => {
    const tokenId = '0x0000000000000000000000000000000000000000000000000000000600000001';
    const price = 0;
    const owner = '0xE6E340D132b5f46d1e472DebcD681B2aBc16e57E';
    const hash = contract.soliditySha3(
      { t: 'uint256', v: tokenId },
      { t: 'uint256', v: price },
      { t: 'bytes32', v: contract.padLeft(owner, 64) },
    );
    const contractHash = await contract.getKeccak(
      tokenId,
      price,
      owner,
    );
    assert.strictEqual(hash, contractHash);
  });

  it('Same structHash', async () => {
    const tokenId = '0x0000000000000000000000000000000000000000000000000000000600000001';
    const price = 0;
    const owner = '0xE6E340D132b5f46d1e472DebcD681B2aBc16e57E';
    const buyer = '0x45b5fa3aea9cee0f594607fcd7d36a5c9ab2b9c5';
    const deadline = '1743912604415';
    const cutAmount = 0;
    const cutAccount = '0xfe3424c7150ced6800735641eaad2c36ddcf148d';
    const typeHash = contract.soliditySha3({
      t: 'string',
      v: 'SP(uint256 tokenId,uint256 price,address owner,address buyer,uint256 deadline,uint256 cutAmount,address cutAccount)',
    });
    const structHash = contract.soliditySha3(
      { t: 'bytes32', v: typeHash },
      { t: 'uint256', v: tokenId },
      { t: 'uint256', v: price },
      { t: 'bytes32', v: contract.padLeft(owner, 64) },
      { t: 'bytes32', v: contract.padLeft(buyer, 64) },
      { t: 'uint256', v: deadline },
      { t: 'uint256', v: cutAmount },
      { t: 'bytes32', v: contract.padLeft(cutAccount, 64) },
    );
    const contractStructHash = await contract.getStructHash(
      tokenId,
      price,
      owner,
      buyer,
      deadline,
      cutAmount,
      cutAccount,
    );
    assert.strictEqual(structHash, contractStructHash);
  });

  it('Recover signer', async () => {
    const domainName = 'Wallburners';
    const contractAddr = '0xe6e340d132b5f46d1e472debcd681b2abc16e57e';
    const tokenId = '0x0000000000000000000000000000000000000000000000000000000600000001';
    const price = 0;
    const owner = '0xE6E340D132b5f46d1e472DebcD681B2aBc16e57E';
    const buyer = '0x45b5fa3aea9cee0f594607fcd7d36a5c9ab2b9c5';
    const deadline = '1743912604415';
    const cutAmount = 0;
    const cutAccount = '0xfe3424c7150ced6800735641eaad2c36ddcf148d';
    const chainId = await contract.getChainId();
    let typeHash = contract.soliditySha3({
      t: 'string',
      v: 'EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)',
    });
    const hashedName = contract.soliditySha3({ t: 'string', v: domainName });
    const hashedVersion = contract.soliditySha3({ t: 'string', v: '1' });
    const domainHash = contract.soliditySha3(
      { t: 'bytes32', v: typeHash },
      { t: 'bytes32', v: hashedName },
      { t: 'bytes32', v: hashedVersion },
      { t: 'uint256', v: chainId },
      { t: 'bytes32', v: contract.padLeft(contractAddr, 64) },
    );
    typeHash = contract.soliditySha3({
      t: 'string',
      v: 'SP(uint256 tokenId,uint256 price,address owner,address buyer,uint256 deadline,uint256 cutAmount,address cutAccount)',
    });
    const structHash = contract.soliditySha3(
      { t: 'bytes32', v: typeHash },
      { t: 'uint256', v: tokenId },
      { t: 'uint256', v: price },
      { t: 'bytes32', v: contract.padLeft(owner, 64) },
      { t: 'bytes32', v: contract.padLeft(buyer, 64) },
      { t: 'uint256', v: deadline },
      { t: 'uint256', v: cutAmount },
      { t: 'bytes32', v: contract.padLeft(cutAccount, 64) },
    );
    const hashTypedDataV4 = contract.soliditySha3(
      { t: 'bytes', v: '0x1901' },
      { t: 'bytes32', v: domainHash },
      { t: 'bytes32', v: structHash },
    );
    const { signature } = await contract.sign(
      hashTypedDataV4,
      `0x${config.eth.burn_op_private_key_hex}`,
    );
    const v = signature.slice(128 + 2, 130 + 2);
    let openZeppelinSig = signature;
    if (v === '00') {
      openZeppelinSig = `${signature.slice(0, 128 + 2)}1b`;
    } else if (v === '01') {
      openZeppelinSig = `${signature.slice(0, 128 + 2)}1c`;
    }
    const signer = await contract.getSigner(
      tokenId,
      '0',
      owner,
      buyer,
      deadline,
      cutAmount,
      cutAccount,
      openZeppelinSig,
      domainHash,
    );
    assert.strictEqual(signer, '0xC539A22A53743A2083cc8673730522cf765E7c66');
  });

  it('Checks recovery', async () => {
    const [domainName, contractAddr,
      tokenId,
      price, owner,
      buyer, deadline, cutAmount,
      cutAccount,
    ] = ['Wallburners', '0x9fe46736679d2d9a65f0992f2272de9f3c7fa6e0',
      '0x0000000000000000000000000000000000000000000000000000002000000001',
      0, '0x9fe46736679d2d9a65f0992f2272de9f3c7fa6e0',
      '0x9d8ca0b9d557e81989854a9a6a683878c85504c7', 1746052780061, 0,
      '0xfe3424c7150ced6800735641eaad2c36ddcf148d',
    ];
    const chainId = await contract.getChainId();
    const typeHash = contract.soliditySha3({
      t: 'string',
      v: 'EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)',
    });
    const hashedName = contract.soliditySha3({ t: 'string', v: domainName });
    const hashedVersion = contract.soliditySha3({ t: 'string', v: '1' });
    const domainHash = contract.soliditySha3(
      { t: 'bytes32', v: typeHash },
      { t: 'bytes32', v: hashedName },
      { t: 'bytes32', v: hashedVersion },
      { t: 'uint256', v: chainId },
      { t: 'bytes32', v: contract.padLeft(contractAddr, 64) },
    );
    const sig = '0xc027fc9c47ca6c6525cfca5176c1a54864d26cbe4a98033dd1f08914ce1cda6b0d605d194a4d75820315ad98ee2fdc7cc2c964cc218ededb9f1273baa23436121b';
    const signer = await contract.getSigner(
      tokenId,
      price.toString(),
      owner,
      buyer,
      deadline,
      cutAmount,
      cutAccount,
      sig,
      domainHash,
    );
    assert.strictEqual(signer, '0xC539A22A53743A2083cc8673730522cf765E7c66');
  });

  it('Simple sign', async () => {
    const { signature } = await contract.sign(
      '0x010203',
      `0x${config.eth.burn_op_private_key_hex}`,
    );
    assert.strictEqual(signature, '0x650f170f5a42e60503998c869250bcd115696cfd9920d83ad6edcf2aae28939e102b04bf09db1b4def92cd7e40d32b08ae0c635131cecd90f4ef14e473b216591b');
  });

  it('Recover from signature', async () => {
    const signer = await contract.createSigner();
    const { signature } = await contract.sign(
      'Message in a bottle',
      signer.privateKey,
    );
    const recovered = contract.recover('Message in a bottle', signature);
    assert.strictEqual(recovered, signer.address);
  });
});
