/* =====================================================================
   Traval Go — Mock Cloud Data Layer
   Replace these arrays/generators with REST/GraphQL/Firebase API calls
   when connecting to your live cloud backend.
   ===================================================================== */

window.TRAVAL_DATA = {
  currencies: {
    USD: { symbol: '$', rate: 1, label: 'USD' },
    INR: { symbol: '₹', rate: 84, label: 'INR' },
    EUR: { symbol: '€', rate: 0.92, label: 'EUR' },
    GBP: { symbol: '£', rate: 0.79, label: 'GBP' },
  },

  destinations: [
    {
      id: 'santorini-greece',
      name: 'Santorini Escape',
      location: 'Santorini, Greece',
      country: 'Greece',
      category: ['beach', 'honeymoon', 'luxury'],
      tag: 'Bestseller',
      duration: '5 Days · 4 Nights',
      rating: 4.9,
      reviews: 418,
      priceUSD: 1290,
      image: 'assets/santorini.jpg',
      description: 'Cliffside whitewashed villas, caldera sunset cruises, and Aegean dining with private airport transfers.',
      amenities: ['Flights + Hotel', 'Breakfast', 'Sunset Cruise', 'Free Cancel'],
      highlights: [
        'Boutique cave suite overlooking Oia caldera',
        'Private catamaran sunset sail with dinner',
        'Guided vineyard tasting in Pyrgos village',
        '24/7 cloud concierge & instant e-tickets'
      ],
      itinerary: [
        { day: 'Day 1', text: 'Arrival, private transfer to Oia cliffside suite & welcome evening.' },
        { day: 'Day 2', text: 'Guided Fira-to-Oia scenic hike and sunset caldera viewpoints.' },
        { day: 'Day 3', text: 'Private catamaran cruise past Red Beach & hot springs.' },
        { day: 'Day 4', text: 'Traditional Cycladic winery tour & leisure beach afternoon.' },
        { day: 'Day 5', text: 'Sunrise breakfast & seamless airport drop-off.' }
      ]
    },
    {
      id: 'swiss-alps-interlaken',
      name: 'Alpine Lake Retreat',
      location: 'Interlaken, Switzerland',
      country: 'Switzerland',
      category: ['mountain', 'luxury'],
      tag: 'Top Rated',
      duration: '6 Days · 5 Nights',
      rating: 4.9,
      reviews: 312,
      priceUSD: 1680,
      image: 'assets/swiss-alps.jpg',
      description: 'Emerald glacial lakes, Jungfraujoch rail excursions, and cozy lakeside chalets nestled in the Swiss Alps.',
      amenities: ['Swiss Rail Pass', 'Chalet Stay', 'Breakfast', 'Airport Transfer'],
      highlights: [
        'Lakeside timber chalet with panoramic peak views',
        'Round-trip Jungfraujoch Top of Europe train',
        'Lake Brienz scenic steamer cruise',
        'Flexible cloud rebooking guarantee'
      ],
      itinerary: [
        { day: 'Day 1', text: 'Scenic train arrival in Interlaken & lakeside chalet check-in.' },
        { day: 'Day 2', text: 'Full-day Jungfraujoch alpine railway & glacier terrace.' },
        { day: 'Day 3', text: 'Lake Brienz turquoise cruise & Iseltwald village walk.' },
        { day: 'Day 4', text: 'Grindelwald First cliff walk & optional mountain zipline.' },
        { day: 'Day 5', text: 'Lauterbrunnen waterfalls tour & Swiss fondue evening.' },
        { day: 'Day 6', text: 'Morning coffee by the lake & Zurich airport express.' }
      ]
    },
    {
      id: 'kyoto-japan',
      name: 'Kyoto Cultural Trail',
      location: 'Kyoto, Japan',
      country: 'Japan',
      category: ['heritage', 'city'],
      tag: 'Trending',
      duration: '5 Days · 4 Nights',
      rating: 4.8,
      reviews: 529,
      priceUSD: 1420,
      image: 'assets/kyoto.jpg',
      description: 'Historic wooden pagodas, serene bamboo groves, traditional ryokan stays, and private tea ceremonies.',
      amenities: ['Ryokan Stay', 'Rail Card', 'Tea Ceremony', 'Guided Tours'],
      highlights: [
        'Stay near historic Gion lantern lanes',
        'Early-access Fushimi Inari & Arashiyama walk',
        'Private matcha tea ceremony with local host',
        'Digital JR pass synced directly to your trip'
      ],
      itinerary: [
        { day: 'Day 1', text: 'Arrive in Kyoto, check into ryokan & Gion evening stroll.' },
        { day: 'Day 2', text: 'Fushimi Inari torii gates, Kiyomizu-dera & Higashiyama.' },
        { day: 'Day 3', text: 'Arashiyama bamboo forest & Tenryu-ji zen gardens.' },
        { day: 'Day 4', text: 'Golden Pavilion, Nishiki Market tasting & tea ceremony.' },
        { day: 'Day 5', text: 'Souvenir shopping & bullet train transfer.' }
      ]
    },
    {
      id: 'bali-ubud',
      name: 'Ubud & Island Bliss',
      location: 'Ubud, Bali',
      country: 'Indonesia',
      category: ['beach', 'honeymoon'],
      tag: 'Cloud Deal',
      duration: '5 Days · 4 Nights',
      rating: 4.8,
      reviews: 684,
      priceUSD: 690,
      image: 'assets/bali.jpg',
      description: 'Emerald rice terraces, private infinity pool villas, waterfall trails, and relaxing Balinese spa rituals.',
      amenities: ['Pool Villa', 'Daily Spa', 'Breakfast', 'Private Driver'],
      highlights: [
        'Private jungle villa with floating breakfast',
        'Tegallalang rice terrace sunrise photography',
        'Couples Balinese aromatherapy spa session',
        'Uluwatu cliffside temple sunset experience'
      ],
      itinerary: [
        { day: 'Day 1', text: 'Denpasar pickup & check-in to Ubud infinity pool villa.' },
        { day: 'Day 2', text: 'Sunrise rice terraces, Tirta Empul temple & coffee farm.' },
        { day: 'Day 3', text: 'Tukad Cepung waterfall & afternoon spa ritual.' },
        { day: 'Day 4', text: 'Uluwatu coastal cliffs, Kecak dance & seafood dinner.' },
        { day: 'Day 5', text: 'Leisure morning swim & airport transfer.' }
      ]
    },
    {
      id: 'udaipur-india',
      name: 'Royal Udaipur Heritage',
      location: 'Udaipur, India',
      country: 'India',
      category: ['heritage', 'luxury', 'honeymoon'],
      tag: 'Popular',
      duration: '4 Days · 3 Nights',
      rating: 4.9,
      reviews: 391,
      priceUSD: 440,
      image: 'assets/udaipur.jpg',
      description: 'Regal sandstone palaces on Lake Pichola, private boat rides at dusk, and curated Rajasthani cuisine.',
      amenities: ['Palace Hotel', 'Lake Cruise', 'Breakfast', 'Heritage Walk'],
      highlights: [
        'Lake-view heritage suite near City Palace',
        'Private sunset boat ride around Jag Mandir',
        'Curated rooftop dining overlooking illuminated ghats',
        'Seamless mobile check-in via Traval Go Cloud'
      ],
      itinerary: [
        { day: 'Day 1', text: 'Arrival & sunset boat ride on Lake Pichola.' },
        { day: 'Day 2', text: 'City Palace, Jagdish Temple & old bazaar walk.' },
        { day: 'Day 3', text: 'Sajjangarh Monsoon Palace & royal cultural dinner.' },
        { day: 'Day 4', text: 'Morning lakeside breakfast & airport transfer.' }
      ]
    },
    {
      id: 'maldives-horizon',
      name: 'Maldives Lagoon Villas',
      location: 'North Malé Atoll, Maldives',
      country: 'Maldives',
      category: ['beach', 'honeymoon', 'luxury', 'city'],
      tag: 'Signature',
      duration: '4 Days · 3 Nights',
      rating: 5.0,
      reviews: 504,
      priceUSD: 1550,
      image: 'assets/hero.jpg',
      description: 'Overwater sunset villas, crystal coral lagoons, speedboat transfers, and curated oceanfront dining.',
      amenities: ['Overwater Villa', 'All Meals', 'Speedboat', 'Snorkeling'],
      highlights: [
        'Direct lagoon access from private sunset deck',
        'Round-trip airport speedboat transfer included',
        'Guided coral reef snorkeling & dolphin cruise',
        'Real-time flight delay rescheduling via cloud'
      ],
      itinerary: [
        { day: 'Day 1', text: 'Arrival in Malé, speedboat transfer & overwater villa check-in.' },
        { day: 'Day 2', text: 'Guided house-reef snorkeling & sunset dolphin cruise.' },
        { day: 'Day 3', text: 'Couples spa pavilion & private sandbank twilight dinner.' },
        { day: 'Day 4', text: 'Sunrise lagoon swim & return speedboat to airport.' }
      ]
    }
  ],

  coupons: [
    {
      code: 'TRAVAL20',
      discountPercent: 20,
      badge: 'New Release',
      title: 'Flat 20% Off Packages',
      description: 'Save up to 20% on all curated cloud-verified holiday packages worldwide.',
      theme: 'sky'
    },
    {
      code: 'CLOUDFLY',
      discountPercent: 15,
      badge: 'Flight Drop',
      title: '15% Off Flights & Stays',
      description: 'Instant edge-synced discount on international flights and boutique hotels.',
      theme: 'violet'
    },
    {
      code: 'FIRSTTRIP',
      discountPercent: 10,
      badge: 'Member Perk',
      title: '10% Off First Booking',
      description: 'Welcome bonus for travelers creating their first Traval Go itinerary.',
      theme: 'sunset'
    }
  ],

  reviews: [
    {
      name: 'Ananya Nair',
      role: 'Product Designer · Bengaluru',
      initials: 'AN',
      text: 'Booked our Bali honeymoon in under 3 minutes. The live price breakdown, instant e-ticket, and cloud sync across my phone and laptop felt effortless.'
    },
    {
      name: 'Marcus Weber',
      role: 'Cloud Architect · Zurich',
      initials: 'MW',
      text: 'Clean interface with zero clutter. Switching currencies, applying promo codes, and managing cancellations from the My Trips drawer just works.'
    },
    {
      name: 'Priya Deshmukh',
      role: 'Travel Photographer · Mumbai',
      initials: 'PD',
      text: 'The Udaipur and Santorini packages had clear day-by-day itineraries and transparent pricing. Best travel booking experience I have tried.'
    }
  ],

  addons: [
    { id: 'insurance', name: 'Cloud Travel Insurance', desc: 'Medical & cancellation protection', priceUSD: 28 },
    { id: 'transfer', name: 'Private Airport Transfer', desc: 'Meet & greet sedan pickup', priceUSD: 35 },
    { id: 'priority', name: 'Priority Check-In & Bag', desc: 'Fast-track lane + 10kg extra', priceUSD: 22 }
  ],

  generateLiveResults(mode, query) {
    const origin = (query.origin || 'Bengaluru (BLR)').trim();
    const dest = (query.dest || 'Santorini, Greece').trim();
    const tierMult = query.cabin === 'Business' ? 2.15 : query.cabin === 'Premium' ? 1.45 : 1;

    if (mode === 'flights') {
      const carriers = [
        { code: 'TG', name: 'TravalGo Air', dep: '06:20', arr: '11:45', dur: '5h 25m', stops: 'Non-stop', base: 245 },
        { code: 'SQ', name: 'SkyLine Cloud', dep: '09:50', arr: '16:10', dur: '6h 20m', stops: 'Non-stop', base: 289 },
        { code: 'EM', name: 'AeroHorizon', dep: '14:15', arr: '22:05', dur: '7h 50m', stops: '1 Stop', base: 205 },
        { code: 'VS', name: 'Velocity Jet', dep: '21:30', arr: '04:15', dur: '6h 45m', stops: 'Non-stop', base: 268 }
      ];
      return carriers.map((c, idx) => ({
        id: `fl-${idx}-${Date.now()}`,
        type: 'Flight',
        badge: c.code,
        title: `${c.name} · ${query.cabin}`,
        subtitle: `${origin} → ${dest}`,
        leftTime: c.dep,
        leftCode: origin.slice(0, 3).toUpperCase(),
        rightTime: c.arr,
        rightCode: dest.slice(0, 3).toUpperCase(),
        midTop: c.dur,
        midBottom: c.stops,
        priceUSD: Math.round(c.base * tierMult),
        perLabel: 'per traveler',
        image: 'assets/hero.jpg',
        location: `${origin} to ${dest}`
      }));
    }

    if (mode === 'hotels') {
      const hotels = [
        { badge: '5★', name: 'Azure Horizon Resort', area: 'Waterfront District', rating: '4.9', base: 165, note: 'Free Breakfast · Pool' },
        { badge: '4★', name: 'CloudStay Boutique Hotel', area: 'City Center', rating: '4.7', base: 112, note: 'Free Cancel · Wi-Fi' },
        { badge: '5★', name: 'Grand Solstice Suites', area: 'Panoramic Cliffside', rating: '4.9', base: 215, note: 'Spa Access · Lounge' }
      ];
      return hotels.map((h, idx) => ({
        id: `ht-${idx}-${Date.now()}`,
        type: 'Hotel',
        badge: h.badge,
        title: h.name,
        subtitle: `${dest} · ${h.area}`,
        leftTime: '14:00',
        leftCode: 'Check-in',
        rightTime: '11:00',
        rightCode: 'Check-out',
        midTop: `★ ${h.rating}`,
        midBottom: h.note,
        priceUSD: Math.round(h.base * tierMult),
        perLabel: 'per night',
        image: 'assets/santorini.jpg',
        location: dest
      }));
    }

    if (mode === 'transfers') {
      const rides = [
        { badge: 'EV', name: 'CloudEV Sedan', seats: 'Up to 3 guests', eta: 'Instant pickup', base: 32 },
        { badge: 'XL', name: 'Executive SUV', seats: 'Up to 6 guests', eta: 'Free 60m wait', base: 54 },
        { badge: 'TR', name: 'Express Rail Transfer', seats: 'Guaranteed seats', eta: '25 min city link', base: 21 }
      ];
      return rides.map((r, idx) => ({
        id: `tr-${idx}-${Date.now()}`,
        type: 'Transfer',
        badge: r.badge,
        title: r.name,
        subtitle: `${origin} → ${dest}`,
        leftTime: 'Door',
        leftCode: origin.slice(0, 10),
        rightTime: 'Door',
        rightCode: dest.slice(0, 10),
        midTop: r.seats,
        midBottom: r.eta,
        priceUSD: Math.round(r.base * (tierMult > 1.5 ? 1.35 : 1)),
        perLabel: 'per vehicle',
        image: 'assets/hero.jpg',
        location: `${origin} to ${dest}`
      }));
    }

    return [];
  }
};
