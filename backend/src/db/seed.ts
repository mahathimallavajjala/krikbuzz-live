import bcrypt from 'bcryptjs';
import { env } from '../config/env';
import { pool, withTransaction } from './pool';
import { runMigrations } from './migrate';

export async function seedDatabase(): Promise<void> {
  await runMigrations();

  await withTransaction(async (client) => {
    const adminHash = await bcrypt.hash(env.adminPassword, 10);
    await client.query(
      `INSERT INTO users (email, password_hash, name, role)
       VALUES ($1, $2, $3, 'admin')
       ON CONFLICT (email) DO NOTHING`,
      [env.adminEmail.toLowerCase(), adminHash, env.adminName]
    );

    const fanHash = await bcrypt.hash('FanPass123!', 10);
    await client.query(
      `INSERT INTO users (email, password_hash, name, role)
       VALUES ($1, $2, $3, 'fan')
       ON CONFLICT (email) DO NOTHING`,
      ['fan@krikbuzz.live', fanHash, 'Cricket Fan']
    );

    // Mandatory always-running demo match
    await client.query(
      `INSERT INTO matches (
         id, title, venue, team_a, team_b, team_a_short, team_b_short,
         team_a_logo, team_b_logo, format, overs_limit, status, current_innings, simulator_running
       )
       VALUES (
         'demo', 'Mumbai Mavericks vs Bengaluru Blasters', 'Wankhede Stadium, Mumbai',
         'Mumbai Mavericks', 'Bengaluru Blasters', 'MM', 'BB',
         'MM', 'BB', 'T20', 20, 'live', 1, TRUE
       )
       ON CONFLICT (id) DO NOTHING`
    );

    await client.query(
      `INSERT INTO innings (match_id, innings_number, batting_team, bowling_team)
       VALUES
         ('demo', 1, 'Mumbai Mavericks', 'Bengaluru Blasters'),
         ('demo', 2, 'Bengaluru Blasters', 'Mumbai Mavericks')
       ON CONFLICT (match_id, innings_number) DO NOTHING`
    );

    // Upcoming match for Landing page
    await client.query(
      `INSERT INTO matches (
         id, title, venue, team_a, team_b, team_a_short, team_b_short,
         team_a_logo, team_b_logo, format, overs_limit, status, current_innings, simulator_running,
         start_time
       )
       VALUES (
         'ind-aus-t20', 'India vs Australia - 3rd T20I', 'M. Chinnaswamy Stadium, Bengaluru',
         'India', 'Australia', 'IND', 'AUS',
         'IND', 'AUS', 'T20', 20, 'upcoming', 1, FALSE,
         NOW() + INTERVAL '4 hours'
       )
       ON CONFLICT (id) DO NOTHING`
    );

    // Completed match for Landing page
    await client.query(
      `INSERT INTO matches (
         id, title, venue, team_a, team_b, team_a_short, team_b_short,
         team_a_logo, team_b_logo, format, overs_limit, status, current_innings, simulator_running,
         result_summary, start_time
       )
       VALUES (
         'eng-nz-t20', 'England vs New Zealand - 1st T20I', 'Lord''s Cricket Ground, London',
         'England', 'New Zealand', 'ENG', 'NZ',
         'ENG', 'NZ', 'T20', 20, 'completed', 2, FALSE,
         'England won by 14 runs', NOW() - INTERVAL '1 day'
       )
       ON CONFLICT (id) DO NOTHING`
    );
  });

  console.log('[Seed] Database seeded successfully.');
}

if (require.main === module) {
  seedDatabase()
    .then(async () => {
      await pool.end();
      process.exit(0);
    })
    .catch(async (err) => {
      console.error('[Seed] Failed:', err);
      await pool.end();
      process.exit(1);
    });
}
