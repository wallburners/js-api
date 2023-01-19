const values = {
  mailfrom: {
    'wallburners.art': 'support@wallburners.art',
    '99cameras.club': 'support@99cameras.club',
  },
};

function getConfig(dns, key) {
  return values[key][dns] ?? values[key];
}

export default getConfig;
