export interface TeamRoster {
  batters: string[];
  bowlers: string[];
}

const ROSTERS: Record<string, TeamRoster> = {
  'Mumbai Mavericks': {
    batters: [
      'Rohit Verma',
      'Ishan Kulkarni',
      'Surya Nair',
      'Tilak Deshmukh',
      'Hardik Joshi',
      'Tim Rao',
      'Nehal Patwardhan',
      'Piyush Kulkarni',
      'Jasprit Gill',
      'Akash Menon',
      'Arjun Shetty'
    ],
    bowlers: [
      'Jasprit Gill',
      'Akash Menon',
      'Hardik Joshi',
      'Piyush Kulkarni',
      'Arjun Shetty'
    ]
  },
  'Bengaluru Blasters': {
    batters: [
      'Virat Kapoor',
      'Faf Iyer',
      'Rajat Sharma',
      'Glenn Chatterjee',
      'Dinesh Reddy',
      'Mahipal Sen',
      'Cameron Das',
      'Mohammed Khan',
      'Yash Thakur',
      'Karn Bhatia',
      'Reece Bose'
    ],
    bowlers: [
      'Mohammed Khan',
      'Yash Thakur',
      'Reece Bose',
      'Karn Bhatia',
      'Glenn Chatterjee'
    ]
  }
};

export function getTeamRoster(teamName: string): TeamRoster {
  if (ROSTERS[teamName]) {
    return ROSTERS[teamName];
  }
  return {
    batters: Array.from({ length: 11 }, (_, i) => `${teamName} Batter ${i + 1}`),
    bowlers: Array.from({ length: 5 }, (_, i) => `${teamName} Bowler ${i + 1}`)
  };
}

export interface GeneratedOutcome {
  runsBatter: number;
  runsExtras: number;
  extraType: 'wide' | 'noball' | 'bye' | 'legbye' | null;
  isLegal: boolean;
  isWicket: boolean;
  wicketType: string | null;
}

const WICKET_TYPES = ['caught', 'bowled', 'lbw', 'run out', 'caught behind'];

export function rollRealisticOutcome(rng = Math.random): GeneratedOutcome {
  const r = rng();
  if (r < 0.32) {
    return { runsBatter: 0, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  }
  if (r < 0.62) {
    return { runsBatter: 1, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  }
  if (r < 0.72) {
    return { runsBatter: 2, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  }
  if (r < 0.74) {
    return { runsBatter: 3, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  }
  if (r < 0.85) {
    return { runsBatter: 4, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  }
  if (r < 0.90) {
    return { runsBatter: 6, runsExtras: 0, extraType: null, isLegal: true, isWicket: false, wicketType: null };
  }
  if (r < 0.94) {
    return { runsBatter: 0, runsExtras: 1, extraType: 'wide', isLegal: false, isWicket: false, wicketType: null };
  }
  if (r < 0.96) {
    const nbRuns = rng() < 0.3 ? 4 : rng() < 0.6 ? 1 : 0;
    return { runsBatter: nbRuns, runsExtras: 1, extraType: 'noball', isLegal: false, isWicket: false, wicketType: null };
  }
  const wicketType = WICKET_TYPES[Math.floor(rng() * WICKET_TYPES.length)];
  return { runsBatter: 0, runsExtras: 0, extraType: null, isLegal: true, isWicket: true, wicketType };
}
