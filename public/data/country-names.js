// Other accepted names for the Countries game, keyed by the country's name in data/capitals.js.
// Answers are compared without accents, punctuation, spaces or a leading "The", and "St" = "Saint",
// so variants that only differ in those ways (Cote d'Ivoire, The Gambia, St Lucia) need no entry.
// Avoid short forms that would match two countries (e.g. "Korea"). Long forms that start with the main
// name (e.g. "Russian Federation") are fine: the main name is accepted as soon as it is typed, and the
// rest of the long form is absorbed rather than starting a new answer.
window.COUNTRY_ALT = {
  // Africa
  'Cabo Verde': ['Cape Verde'],
  'Central African Republic': ['CAR'],
  'Democratic Republic of the Congo': ['DR Congo', 'DRC', 'Democratic Republic of Congo', 'Zaire'],
  'Republic of the Congo': ['Congo', 'Republic of Congo', 'Congo Republic'],
  "Côte d'Ivoire": ['Ivory Coast'],
  'Eswatini': ['Swaziland'],
  'São Tomé and Príncipe': ['Sao Tome'],
  // Asia
  'Brunei': ['Brunei Darussalam'],
    'Laos': ['Lao', 'Lao PDR'],
  'Myanmar': ['Burma'],
  'North Korea': ['DPRK', "Democratic People's Republic of Korea"],
  'South Korea': ['Republic of Korea', 'ROK'],
  'Palestine': ['State of Palestine', 'Palestinian Territories'],
  'Syria': ['Syrian Arab Republic'],
  'Timor-Leste': ['East Timor'],
  'Turkey': ['Türkiye'],
  'United Arab Emirates': ['UAE', 'Emirates'],
  // Europe
  'Bosnia and Herzegovina': ['Bosnia', 'Bosnia-Herzegovina'],
  'Czechia': ['Czech Republic'],
  'Ireland': ['Republic of Ireland', 'Eire'],
  'Moldova': ['Republic of Moldova'],
  'Netherlands': ['Holland'],
  'North Macedonia': ['Macedonia'],
  'Russia': ['Russian Federation'],
  'United Kingdom': ['UK', 'Great Britain', 'Britain'],
  'Vatican City': ['Vatican', 'Holy See'],
  // North America
  'Antigua and Barbuda': ['Antigua'],
  'Saint Kitts and Nevis': ['Saint Kitts'],
  'Saint Vincent and the Grenadines': ['Saint Vincent'],
  'Trinidad and Tobago': ['Trinidad'],
  'United States': ['USA', 'US', 'United States of America', 'America'],
  // Oceania
  'Micronesia': ['Federated States of Micronesia', 'FSM'],
  'Papua New Guinea': ['PNG'],
};
