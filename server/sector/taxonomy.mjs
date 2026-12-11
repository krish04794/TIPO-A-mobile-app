// Seed taxonomy for the Sector Analysis module.
// Inserted into MongoDB on first run only (never overwrites admin edits).
// `keywords` drive automatic IPO classification: they are matched against the NSE
// "basic industry" label that each IPO carries in the feed (e.g. "Iron & Steel").
// Sub-sector keywords are tried first, then sector keywords.

export const SECTORS = [
  {
    id: 'banking-financial', name: 'Banking & Financial Services', icon: 'briefcase',
    description: 'Banks, NBFCs, housing finance, brokers, asset managers and other lenders and financial intermediaries.',
    keywords: ['bank', 'financ', 'nbfc', 'credit', 'lending', 'capital market', 'broking', 'stock broking', 'asset management', 'fintech'],
    subs: [
      ['private-banks', 'Private Sector Banks', ['private sector bank', 'other bank']],
      ['psu-banks', 'Public Sector Banks', ['public sector bank']],
      ['nbfc', 'NBFCs & Lenders', ['nbfc', 'non banking', 'microfinance', 'consumer finance', 'lending']],
      ['housing-finance', 'Housing Finance', ['housing finance']],
      ['capital-markets', 'Capital Markets & Asset Management', ['broking', 'capital market', 'asset management', 'exchange', 'depositor', 'wealth']],
      ['other-financial', 'Other Financial Services', ['other financial', 'financial technology', 'fintech', 'financial institution']],
    ],
  },
  {
    id: 'information-technology', name: 'Information Technology', icon: 'cpu',
    description: 'IT services, software products, engineering R&D and IT-enabled services.',
    keywords: ['software', 'computer', 'it enabled', 'information technology', 'internet', 'digital', 'data processing'],
    subs: [
      ['it-services', 'IT Services & Consulting', ['computers - software', 'it services', 'software & services', 'consulting']],
      ['er-d', 'Engineering R&D Services', ['engineering services', 'r&d']],
      ['software-products', 'Software Products & Platforms', ['software products', 'saas', 'internet', 'platform']],
      ['ites', 'IT-Enabled Services & BPM', ['it enabled', 'bpo', 'business process']],
    ],
  },
  {
    id: 'pharmaceuticals', name: 'Pharmaceuticals', icon: 'activity',
    description: 'Formulations, generics, active pharmaceutical ingredients (APIs) and contract manufacturing (CDMO).',
    keywords: ['pharma', 'drug', 'api', 'formulation', 'biotech'],
    subs: [
      ['formulations', 'Formulations & Generics', ['pharmaceuticals', 'formulation', 'generic']],
      ['api-cdmo', 'API & CDMO', ['api', 'bulk drug', 'cdmo', 'contract research', 'crams']],
      ['biotech', 'Biotechnology', ['biotech', 'biological']],
    ],
  },
  {
    id: 'healthcare', name: 'Healthcare', icon: 'heart',
    description: 'Hospitals, diagnostics, medical devices and healthcare services.',
    keywords: ['hospital', 'healthcare', 'health care', 'diagnostic', 'medical', 'clinic'],
    subs: [
      ['hospitals', 'Hospitals', ['hospital']],
      ['diagnostics', 'Diagnostics', ['diagnostic', 'pathology', 'laborator']],
      ['medical-devices', 'Medical Equipment & Supplies', ['medical equipment', 'medical supplies', 'medical device']],
      ['healthcare-services', 'Other Healthcare Services', ['healthcare service', 'health care service']],
    ],
  },
  {
    id: 'automobile', name: 'Automobile & Auto Components', icon: 'truck',
    description: 'Vehicle makers, auto component suppliers, tyres and EV manufacturers.',
    keywords: ['auto', 'vehicle', 'tyre', 'tire', 'tractor', 'two wheeler', 'electric vehicle'],
    subs: [
      ['passenger-vehicles', 'Passenger & Commercial Vehicles', ['passenger car', 'commercial vehicle', 'utility vehicle', 'tractor']],
      ['two-wheelers', 'Two & Three Wheelers', ['2/3 wheelers', 'two wheeler', 'three wheeler', 'electric vehicle']],
      ['auto-components', 'Auto Components', ['auto component', 'auto parts', 'auto ancillar']],
      ['tyres', 'Tyres & Rubber', ['tyre', 'tire', 'rubber']],
    ],
  },
  {
    id: 'fmcg', name: 'FMCG & Food', icon: 'shopping-bag',
    description: 'Packaged foods, beverages, personal and household care, edible oils and agri-food products.',
    keywords: ['food', 'beverage', 'personal care', 'household', 'fmcg', 'edible oil', 'tea', 'coffee', 'dairy', 'agricultural product', 'sugar', 'tobacco', 'cigarette'],
    subs: [
      ['packaged-foods', 'Packaged Foods & Dairy', ['food', 'dairy', 'bakery', 'snack']],
      ['personal-care', 'Personal & Household Care', ['personal care', 'household', 'cosmetic']],
      ['beverages', 'Beverages', ['beverage', 'tea', 'coffee', 'brewer', 'distiller']],
      ['agri-commodities', 'Edible Oils & Agri Products', ['edible oil', 'agricultural product', 'agricultural', 'sugar', 'rice', 'seeds']],
      ['tobacco', 'Diversified FMCG & Tobacco', ['tobacco', 'cigarette', 'diversified fmcg']],
    ],
  },
  {
    id: 'energy', name: 'Energy & Power', icon: 'zap',
    description: 'Oil & gas, refining, power generation and transmission, and renewable energy.',
    keywords: ['oil', 'gas', 'petroleum', 'refiner', 'power', 'energy', 'solar', 'wind', 'renewable'],
    subs: [
      ['oil-gas', 'Oil, Gas & Refining', ['oil', 'gas', 'petroleum', 'refiner', 'lpg', 'cng']],
      ['power-generation', 'Power Generation & Utilities', ['power generation', 'integrated power', 'power utilit', 'power - generation']],
      ['renewables', 'Renewable Energy & Solar', ['renewable', 'solar', 'wind', 'green energy']],
      ['power-transmission', 'Power Transmission & Distribution', ['power transmission', 'transmission line', 'power distribution', 'power trading']],
    ],
  },
  {
    id: 'infrastructure', name: 'Infrastructure & Construction', icon: 'tool',
    description: 'Civil construction and EPC contractors, cement, ports, roads and logistics infrastructure.',
    keywords: ['construction', 'civil', 'infrastructure', 'epc', 'cement', 'road', 'port', 'airport', 'logistic', 'railway'],
    subs: [
      ['construction-epc', 'Civil Construction & EPC', ['civil construction', 'construction', 'epc', 'engineering & construction']],
      ['cement', 'Cement & Building Materials', ['cement', 'building material', 'ceramic', 'tiles']],
      ['ports-logistics', 'Ports, Logistics & Transport', ['port', 'logistic', 'shipping', 'courier', 'transport', 'airport', 'railway']],
    ],
  },
  {
    id: 'real-estate', name: 'Real Estate', icon: 'home',
    description: 'Residential, commercial and mixed-use property developers and REIT-like operators.',
    keywords: ['real estate', 'realty', 'residential', 'commercial propert', 'property', 'township'],
    subs: [
      ['residential', 'Residential Developers', ['residential', 'housing project', 'township']],
      ['commercial-re', 'Commercial & Retail Real Estate', ['commercial', 'mall', 'office']],
    ],
  },
  {
    id: 'telecom', name: 'Telecommunications', icon: 'radio',
    description: 'Telecom operators, tower companies and telecom equipment makers.',
    keywords: ['telecom', 'telecommunication', 'tower', 'cellular'],
    subs: [
      ['telecom-services', 'Telecom Services & Towers', ['telecom - services', 'telecom services', 'tower', 'cellular']],
      ['telecom-equipment', 'Telecom Equipment & Cables', ['telecom - equipment', 'telecom equipment', 'optical fibre', 'optical fiber']],
    ],
  },
  {
    id: 'chemicals', name: 'Chemicals', icon: 'droplet',
    description: 'Specialty and commodity chemicals, agrochemicals, fertilisers and paints.',
    keywords: ['chemical', 'agrochem', 'pesticide', 'fertili', 'paint', 'dyes', 'pigment', 'petrochemical'],
    subs: [
      ['specialty-chemicals', 'Specialty Chemicals', ['specialty chemical', 'speciality chemical', 'dyes', 'pigment', 'fluoro']],
      ['commodity-chemicals', 'Commodity & Petrochemicals', ['commodity chemical', 'petrochemical', 'alkali', 'carbon black']],
      ['agrochemicals', 'Agrochemicals & Fertilisers', ['agrochem', 'pesticide', 'fertili', 'crop protection']],
      ['paints', 'Paints & Adhesives', ['paint', 'adhesive', 'coating']],
    ],
  },
  {
    id: 'manufacturing', name: 'Capital Goods & Manufacturing', icon: 'settings',
    description: 'Industrial products, electrical and heavy equipment, defence, packaging and engineering manufacturers.',
    keywords: ['industrial', 'electrical equipment', 'heavy electrical', 'packaging', 'machinery', 'capital goods', 'defence', 'aerospace', 'castings', 'forging', 'engineering', 'plastic', 'cables', 'pumps', 'compressor', 'bearing'],
    subs: [
      ['industrial-products', 'Industrial Products & Machinery', ['industrial product', 'other industrial', 'machinery', 'castings', 'forging', 'bearing', 'pumps', 'compressor', 'industrial machinery']],
      ['electrical-equipment', 'Electrical & Heavy Equipment', ['heavy electrical', 'electrical equipment', 'cables', 'transformer', 'switchgear']],
      ['defence-aerospace', 'Defence & Aerospace', ['defence', 'aerospace']],
      ['packaging-plastics', 'Packaging & Plastics', ['packaging', 'plastic', 'polymer']],
    ],
  },
  {
    id: 'metals-mining', name: 'Metals & Mining', icon: 'layers',
    description: 'Steel, non-ferrous metals (copper, aluminium, zinc) and mining companies.',
    keywords: ['steel', 'iron', 'copper', 'alumin', 'zinc', 'metal', 'mining', 'mineral', 'coal', 'ferro'],
    subs: [
      ['steel', 'Iron & Steel', ['iron & steel', 'steel', 'iron', 'ferro alloy', 'sponge iron', 'pipes']],
      ['non-ferrous', 'Non-Ferrous Metals', ['copper', 'alumin', 'zinc', 'non ferrous', 'non-ferrous', 'precious metal']],
      ['mining', 'Mining & Minerals', ['mining', 'mineral', 'coal', 'iron ore']],
    ],
  },
  {
    id: 'consumer-durables', name: 'Consumer Durables', icon: 'tv',
    description: 'Consumer electronics, home appliances, electricals, furniture, and gems & jewellery.',
    keywords: ['consumer electronic', 'durable', 'appliance', 'jewellery', 'jewelry', 'gems', 'watches', 'furniture', 'footwear', 'household electrical'],
    subs: [
      ['electronics-appliances', 'Consumer Electronics & Appliances', ['consumer electronic', 'appliance', 'air condition', 'household electrical', 'electronic manufacturing']],
      ['jewellery', 'Gems, Jewellery & Watches', ['jewellery', 'jewelry', 'gems', 'watches']],
      ['home-lifestyle', 'Home & Lifestyle Products', ['furniture', 'footwear', 'furnishing', 'houseware', 'plywood']],
    ],
  },
  {
    id: 'insurance', name: 'Insurance', icon: 'shield',
    description: 'Life, general and standalone health insurers.',
    keywords: ['insurance', 'insurer'],
    subs: [
      ['life-insurance', 'Life Insurance', ['life insurance']],
      ['general-insurance', 'General & Health Insurance', ['general insurance', 'health insurance', 'non-life']],
    ],
  },
  {
    id: 'consumer-services', name: 'Retail & Consumer Services', icon: 'shopping-cart',
    description: 'Retailers, e-commerce, hotels and travel, restaurants, media and other consumer services.',
    keywords: ['retail', 'e-commerce', 'ecommerce', 'hotel', 'resort', 'travel', 'tour', 'restaurant', 'film', 'media', 'entertainment', 'consumer service', 'education', 'hospitality', 'amusement'],
    subs: [
      ['retail', 'Retail & E-commerce', ['retail', 'e-commerce', 'ecommerce', 'department store', 'speciality retail', 'diversified retail', 'internet & catalogue']],
      ['hotels-travel', 'Hotels, Travel & Tourism', ['hotel', 'resort', 'travel', 'tour', 'hospitality', 'amusement']],
      ['restaurants', 'Restaurants & Food Delivery', ['restaurant', 'food delivery', 'quick service']],
      ['media-entertainment', 'Media & Entertainment', ['film', 'media', 'entertainment', 'broadcast', 'publishing', 'advertis']],
      ['other-consumer-services', 'Education & Other Services', ['education', 'consumer service', 'other consumer', 'staffing', 'facility']],
    ],
  },
  {
    id: 'textiles', name: 'Textiles & Apparel', icon: 'scissors',
    description: 'Yarn, fabrics, home textiles and branded apparel.',
    keywords: ['textile', 'apparel', 'garment', 'yarn', 'fabric', 'cotton', 'innerwear'],
    subs: [
      ['apparel', 'Apparel & Branded Garments', ['apparel', 'garment', 'innerwear', 'clothing']],
      ['textiles-fabrics', 'Yarn, Fabrics & Home Textiles', ['textile', 'yarn', 'fabric', 'cotton', 'home textile', 'spinning']],
    ],
  },
];

// Seed listed companies: [NSE symbol, display name, sub-sector id].
// Every symbol is verified against Screener.in on first refresh; unverified ones are hidden.
export const COMPANIES = {
  'banking-financial': [
    ['HDFCBANK', 'HDFC Bank', 'private-banks'], ['ICICIBANK', 'ICICI Bank', 'private-banks'], ['KOTAKBANK', 'Kotak Mahindra Bank', 'private-banks'],
    ['AXISBANK', 'Axis Bank', 'private-banks'], ['SBIN', 'State Bank of India', 'psu-banks'], ['BANKBARODA', 'Bank of Baroda', 'psu-banks'],
    ['BAJFINANCE', 'Bajaj Finance', 'nbfc'], ['SHRIRAMFIN', 'Shriram Finance', 'nbfc'], ['CHOLAFIN', 'Cholamandalam Investment & Finance', 'nbfc'],
    ['HDBFS', 'HDB Financial Services', 'nbfc'], ['BAJAJHFL', 'Bajaj Housing Finance', 'housing-finance'], ['LICHSGFIN', 'LIC Housing Finance', 'housing-finance'],
    ['HDFCAMC', 'HDFC Asset Management', 'capital-markets'], ['ANGELONE', 'Angel One', 'capital-markets'], ['GROWW', 'Billionbrains Garage Ventures (Groww)', 'capital-markets'],
    ['IREDA', 'Indian Renewable Energy Development Agency', 'other-financial'],
  ],
  'information-technology': [
    ['TCS', 'Tata Consultancy Services', 'it-services'], ['INFY', 'Infosys', 'it-services'], ['HCLTECH', 'HCL Technologies', 'it-services'],
    ['WIPRO', 'Wipro', 'it-services'], ['TECHM', 'Tech Mahindra', 'it-services'], ['LTIM', 'LTIMindtree', 'it-services'],
    ['PERSISTENT', 'Persistent Systems', 'it-services'], ['COFORGE', 'Coforge', 'it-services'], ['MPHASIS', 'Mphasis', 'it-services'],
    ['TATATECH', 'Tata Technologies', 'er-d'], ['KPITTECH', 'KPIT Technologies', 'er-d'], ['LTTS', 'L&T Technology Services', 'er-d'],
  ],
  pharmaceuticals: [
    ['SUNPHARMA', 'Sun Pharmaceutical Industries', 'formulations'], ['DRREDDY', "Dr. Reddy's Laboratories", 'formulations'], ['CIPLA', 'Cipla', 'formulations'],
    ['LUPIN', 'Lupin', 'formulations'], ['ZYDUSLIFE', 'Zydus Lifesciences', 'formulations'], ['AUROPHARMA', 'Aurobindo Pharma', 'formulations'],
    ['TORNTPHARM', 'Torrent Pharmaceuticals', 'formulations'], ['GLENMARK', 'Glenmark Pharmaceuticals', 'formulations'], ['ALKEM', 'Alkem Laboratories', 'formulations'],
    ['MANKIND', 'Mankind Pharma', 'formulations'], ['APLLTD', 'Alembic Pharmaceuticals', 'formulations'], ['DIVISLAB', "Divi's Laboratories", 'api-cdmo'],
    ['GLAND', 'Gland Pharma', 'api-cdmo'], ['BIOCON', 'Biocon', 'biotech'],
  ],
  healthcare: [
    ['APOLLOHOSP', 'Apollo Hospitals Enterprise', 'hospitals'], ['MAXHEALTH', 'Max Healthcare Institute', 'hospitals'], ['FORTIS', 'Fortis Healthcare', 'hospitals'],
    ['NH', 'Narayana Hrudayalaya', 'hospitals'], ['LALPATHLAB', 'Dr. Lal PathLabs', 'diagnostics'], ['METROPOLIS', 'Metropolis Healthcare', 'diagnostics'],
    ['POLYMED', 'Poly Medicure', 'medical-devices'],
  ],
  automobile: [
    ['MARUTI', 'Maruti Suzuki India', 'passenger-vehicles'], ['M&M', 'Mahindra & Mahindra', 'passenger-vehicles'], ['HYUNDAI', 'Hyundai Motor India', 'passenger-vehicles'],
    ['ASHOKLEY', 'Ashok Leyland', 'passenger-vehicles'], ['BAJAJ-AUTO', 'Bajaj Auto', 'two-wheelers'], ['HEROMOTOCO', 'Hero MotoCorp', 'two-wheelers'],
    ['EICHERMOT', 'Eicher Motors', 'two-wheelers'], ['TVSMOTOR', 'TVS Motor Company', 'two-wheelers'], ['OLAELEC', 'Ola Electric Mobility', 'two-wheelers'],
    ['BOSCHLTD', 'Bosch', 'auto-components'], ['MOTHERSON', 'Samvardhana Motherson International', 'auto-components'], ['BHARATFORG', 'Bharat Forge', 'auto-components'],
    ['UNOMINDA', 'Uno Minda', 'auto-components'], ['MRF', 'MRF', 'tyres'], ['APOLLOTYRE', 'Apollo Tyres', 'tyres'], ['BALKRISIND', 'Balkrishna Industries', 'tyres'], ['CEATLTD', 'CEAT', 'tyres'],
  ],
  fmcg: [
    ['HINDUNILVR', 'Hindustan Unilever', 'personal-care'], ['ITC', 'ITC', 'tobacco'], ['NESTLEIND', 'Nestle India', 'packaged-foods'],
    ['BRITANNIA', 'Britannia Industries', 'packaged-foods'], ['DABUR', 'Dabur India', 'personal-care'], ['GODREJCP', 'Godrej Consumer Products', 'personal-care'],
    ['MARICO', 'Marico', 'personal-care'], ['COLPAL', 'Colgate-Palmolive (India)', 'personal-care'], ['TATACONSUM', 'Tata Consumer Products', 'beverages'],
    ['VBL', 'Varun Beverages', 'beverages'], ['AWL', 'AWL Agri Business', 'agri-commodities'], ['PATANJALI', 'Patanjali Foods', 'agri-commodities'],
  ],
  energy: [
    ['RELIANCE', 'Reliance Industries', 'oil-gas'], ['ONGC', 'Oil & Natural Gas Corporation', 'oil-gas'], ['IOC', 'Indian Oil Corporation', 'oil-gas'],
    ['BPCL', 'Bharat Petroleum Corporation', 'oil-gas'], ['GAIL', 'GAIL (India)', 'oil-gas'], ['NTPC', 'NTPC', 'power-generation'],
    ['TATAPOWER', 'Tata Power Company', 'power-generation'], ['ADANIPOWER', 'Adani Power', 'power-generation'], ['POWERGRID', 'Power Grid Corporation of India', 'power-transmission'],
    ['ADANIGREEN', 'Adani Green Energy', 'renewables'], ['NTPCGREEN', 'NTPC Green Energy', 'renewables'], ['WAAREEENER', 'Waaree Energies', 'renewables'],
    ['PREMIERENE', 'Premier Energies', 'renewables'],
  ],
  infrastructure: [
    ['LT', 'Larsen & Toubro', 'construction-epc'], ['NCC', 'NCC', 'construction-epc'], ['RVNL', 'Rail Vikas Nigam', 'construction-epc'],
    ['KEC', 'KEC International', 'construction-epc'], ['KPIL', 'Kalpataru Projects International', 'construction-epc'], ['ULTRACEMCO', 'UltraTech Cement', 'cement'],
    ['AMBUJACEM', 'Ambuja Cements', 'cement'], ['SHREECEM', 'Shree Cement', 'cement'], ['ADANIPORTS', 'Adani Ports & SEZ', 'ports-logistics'],
    ['CONCOR', 'Container Corporation of India', 'ports-logistics'], ['DELHIVERY', 'Delhivery', 'ports-logistics'],
  ],
  'real-estate': [
    ['DLF', 'DLF', 'residential'], ['GODREJPROP', 'Godrej Properties', 'residential'], ['LODHA', 'Lodha Developers', 'residential'],
    ['OBEROIRLTY', 'Oberoi Realty', 'residential'], ['PRESTIGE', 'Prestige Estates Projects', 'residential'], ['PHOENIXLTD', 'Phoenix Mills', 'commercial-re'],
  ],
  telecom: [
    ['BHARTIARTL', 'Bharti Airtel', 'telecom-services'], ['IDEA', 'Vodafone Idea', 'telecom-services'], ['INDUSTOWER', 'Indus Towers', 'telecom-services'],
    ['TATACOMM', 'Tata Communications', 'telecom-services'], ['HFCL', 'HFCL', 'telecom-equipment'], ['TEJASNET', 'Tejas Networks', 'telecom-equipment'],
  ],
  chemicals: [
    ['PIDILITIND', 'Pidilite Industries', 'paints'], ['ASIANPAINT', 'Asian Paints', 'paints'], ['BERGEPAINT', 'Berger Paints India', 'paints'],
    ['SRF', 'SRF', 'specialty-chemicals'], ['DEEPAKNTR', 'Deepak Nitrite', 'specialty-chemicals'], ['NAVINFLUOR', 'Navin Fluorine International', 'specialty-chemicals'],
    ['AARTIIND', 'Aarti Industries', 'specialty-chemicals'], ['UPL', 'UPL', 'agrochemicals'], ['PIIND', 'PI Industries', 'agrochemicals'],
    ['COROMANDEL', 'Coromandel International', 'agrochemicals'], ['CHAMBLFERT', 'Chambal Fertilisers & Chemicals', 'agrochemicals'],
  ],
  manufacturing: [
    ['SIEMENS', 'Siemens', 'electrical-equipment'], ['ABB', 'ABB India', 'electrical-equipment'], ['BHEL', 'Bharat Heavy Electricals', 'electrical-equipment'],
    ['CGPOWER', 'CG Power & Industrial Solutions', 'electrical-equipment'], ['POLYCAB', 'Polycab India', 'electrical-equipment'], ['HAL', 'Hindustan Aeronautics', 'defence-aerospace'],
    ['BEL', 'Bharat Electronics', 'defence-aerospace'], ['CUMMINSIND', 'Cummins India', 'industrial-products'], ['TIMKEN', 'Timken India', 'industrial-products'],
    ['SUPREMEIND', 'Supreme Industries', 'packaging-plastics'], ['UFLEX', 'UFlex', 'packaging-plastics'], ['EPL', 'EPL', 'packaging-plastics'],
  ],
  'metals-mining': [
    ['TATASTEEL', 'Tata Steel', 'steel'], ['JSWSTEEL', 'JSW Steel', 'steel'], ['JINDALSTEL', 'Jindal Steel', 'steel'], ['SAIL', 'Steel Authority of India', 'steel'],
    ['HINDALCO', 'Hindalco Industries', 'non-ferrous'], ['VEDL', 'Vedanta', 'non-ferrous'], ['NATIONALUM', 'National Aluminium Company', 'non-ferrous'],
    ['HINDCOPPER', 'Hindustan Copper', 'non-ferrous'], ['HINDZINC', 'Hindustan Zinc', 'non-ferrous'], ['COALINDIA', 'Coal India', 'mining'], ['NMDC', 'NMDC', 'mining'],
  ],
  'consumer-durables': [
    ['TITAN', 'Titan Company', 'jewellery'], ['KALYANKJIL', 'Kalyan Jewellers India', 'jewellery'], ['HAVELLS', 'Havells India', 'electronics-appliances'],
    ['VOLTAS', 'Voltas', 'electronics-appliances'], ['BLUESTARCO', 'Blue Star', 'electronics-appliances'], ['DIXON', 'Dixon Technologies (India)', 'electronics-appliances'],
    ['CROMPTON', 'Crompton Greaves Consumer Electricals', 'electronics-appliances'], ['WHIRLPOOL', 'Whirlpool of India', 'electronics-appliances'],
    ['LGEINDIA', 'LG Electronics India', 'electronics-appliances'], ['AMBER', 'Amber Enterprises India', 'electronics-appliances'], ['BATAINDIA', 'Bata India', 'home-lifestyle'],
  ],
  insurance: [
    ['LICI', 'Life Insurance Corporation of India', 'life-insurance'], ['SBILIFE', 'SBI Life Insurance', 'life-insurance'], ['HDFCLIFE', 'HDFC Life Insurance', 'life-insurance'],
    ['ICICIPRULI', 'ICICI Prudential Life Insurance', 'life-insurance'], ['ICICIGI', 'ICICI Lombard General Insurance', 'general-insurance'],
    ['NIACL', 'The New India Assurance', 'general-insurance'], ['STARHEALTH', 'Star Health & Allied Insurance', 'general-insurance'], ['GODIGIT', 'Go Digit General Insurance', 'general-insurance'],
  ],
  'consumer-services': [
    ['DMART', 'Avenue Supermarts', 'retail'], ['TRENT', 'Trent', 'retail'], ['VMM', 'Vishal Mega Mart', 'retail'], ['NYKAA', 'FSN E-Commerce Ventures (Nykaa)', 'retail'],
    ['LENSKART', 'Lenskart Solutions', 'retail'], ['ETERNAL', 'Eternal (Zomato)', 'restaurants'], ['SWIGGY', 'Swiggy', 'restaurants'], ['JUBLFOOD', 'Jubilant FoodWorks', 'restaurants'],
    ['INDHOTEL', 'The Indian Hotels Company', 'hotels-travel'], ['LEMONTREE', 'Lemon Tree Hotels', 'hotels-travel'], ['IRCTC', 'Indian Railway Catering & Tourism', 'hotels-travel'],
    ['PVRINOX', 'PVR INOX', 'media-entertainment'], ['NAUKRI', 'Info Edge (India)', 'other-consumer-services'],
  ],
  textiles: [
    ['PAGEIND', 'Page Industries', 'apparel'], ['ABFRL', 'Aditya Birla Fashion & Retail', 'apparel'], ['KPRMILL', 'K.P.R. Mill', 'textiles-fabrics'],
    ['TRIDENT', 'Trident', 'textiles-fabrics'], ['WELSPUNLIV', 'Welspun Living', 'textiles-fabrics'], ['ARVIND', 'Arvind', 'textiles-fabrics'],
  ],
};
