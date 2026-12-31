export interface SampleSoil {
  id: string;
  name: {
    en: string;
    hi: string;
    mr: string;
  };
  description: {
    en: string;
    hi: string;
    mr: string;
  };
  imageUrl: string;
  defaultRegion: string;
  defaultSeason: string;
  defaultGoals: string;
  defaultTillage: string;
}

export const HERO_FIELD_IMAGE = '/src/assets/images/hero_agronomy_field_1798694927587.jpg';

export const sampleSoils: SampleSoil[] = [
  {
    id: 'loam',
    name: {
      en: 'Rich Loam Topsoil',
      hi: 'समृद्ध दोमट मिट्टी',
      mr: 'सुपीक भुसभुशीत माती'
    },
    description: {
      en: 'Dark, crumbly topsoil with balanced aggregate structure and organic root fibers.',
      hi: 'उत्कृष्ट संरचना और संतुलित कार्बनिक पदार्थों के साथ गहरी, भुरभुरी मिट्टी।',
      mr: 'उत्कृष्ट संरचना आणि सेंद्रिय पदार्थांनी समृद्ध काळी भुसभुशीत माती.'
    },
    imageUrl: '/src/assets/images/soil_sample_loam_1798694926069.jpg',
    defaultRegion: 'Midwest Agricultural Belt',
    defaultSeason: 'Spring Planting',
    defaultGoals: 'High Yield Corn & Soybeans',
    defaultTillage: 'Minimum Till / No-Till'
  },
  {
    id: 'clay',
    name: {
      en: 'Cracked Dry Clay',
      hi: 'दरार वाली सूखी चिकनी मिट्टी',
      mr: 'तडे गेलेली कोरडी चिकणमाती'
    },
    description: {
      en: 'Heavy clay exhibiting polygonal desiccation cracks and surface crusting.',
      hi: 'नमी के वाष्पीकरण और संघनन के कारण सतह पर दरारें दिखाने वाली भारी चिकनी मिट्टी।',
      mr: 'ओलावा कमी झाल्यामुळे आणि कडकपणामुळे पृष्ठभागावर तडे गेलेली भारी चिकणमाती.'
    },
    imageUrl: '/src/assets/images/soil_sample_clay_1798694927108.jpg',
    defaultRegion: 'Central Valley, Regional Plains',
    defaultSeason: 'Dry Summer Season',
    defaultGoals: 'Moisture Retention & Aeration',
    defaultTillage: 'Conventional Tillage'
  },
  {
    id: 'sandy',
    name: {
      en: 'Sandy Soil',
      hi: 'रेतीली कृषि मिट्टी',
      mr: 'वाळूयुक्त शेतीची माती'
    },
    description: {
      en: 'Coarse quartz-rich soil with rapid drainage and low nutrient retention.',
      hi: 'तेजी से पानी निकासी और कम पोषक तत्व धारण क्षमता वाली मोटे गठन वाली मिट्टी।',
      mr: 'पाण्याचा जलद निचरा होणारी आणि पोषक घटक कमी असलेली वाळूयुक्त माती.'
    },
    imageUrl: '/src/assets/images/soil_sample_sandy_1798694927282.jpg',
    defaultRegion: 'Coastal Plain / Arid Region',
    defaultSeason: 'Pre-Monsoon Season',
    defaultGoals: 'Drought-tolerant Root Crops',
    defaultTillage: 'Cover Cropping & Mulching'
  },
  {
    id: 'organic',
    name: {
      en: 'Organic Compost Soil',
      hi: 'खादयुक्त जैविक मिट्टी',
      mr: 'सेंद्रिय खतयुक्त काळी माती'
    },
    description: {
      en: 'Dark, biologically active soil enriched with leaf mold and decomposed residue.',
      hi: 'खाद और फसल के अवशेषों से समृद्ध गहरी, अत्यधिक जैविक सक्रिय मिट्टी।',
      mr: 'कंपोस्ट आणि पिकाच्या अवशेषांनी समृद्ध अत्यंत सक्रिय जैविक माती.'
    },
    imageUrl: '/src/assets/images/soil_sample_organic_1798694927028.jpg',
    defaultRegion: 'Organic Valley / Horticulture Plot',
    defaultSeason: 'Early Autumn Preparation',
    defaultGoals: 'Organic Vegetable Production',
    defaultTillage: 'Bio-intensive No-Till'
  }
];
