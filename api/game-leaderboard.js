
const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_KEY = process.env.SUPABASE_PUBLISHABLE_KEY;

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (!SUPABASE_URL || !SUPABASE_KEY) {
    return res.status(500).json({ error: "Supabase configuration missing" });
  }

  const headers = {
    "Content-Type": "application/json",
    apikey: SUPABASE_KEY,
    Authorization: `Bearer ${SUPABASE_KEY}`
  };

  try {
    if (req.method === "GET") {
      const response = await fetch(
        `${SUPABASE_URL}/rest/v1/game_leaderboard?select=username,total_score,total_crystals,games_played&order=total_score.desc&limit=10`,
        { headers }
      );

      const data = await response.json();
      return res.status(response.status).json(data);
    }

    if (req.method === "POST") {
      const { username, score, crystals } = req.body || {};

      if (
        typeof username !== "string" ||
        !/^@[A-Za-z0-9_]{1,15}$/.test(username) ||
        !Number.isInteger(score) ||
        score < 0 ||
        score > 100000 ||
        !Number.isInteger(crystals) ||
        crystals < 0 ||
        crystals > 10000
      ) {
        return res.status(400).json({ error: "Invalid game result" });
      }

      const response = await fetch(
        `${SUPABASE_URL}/rest/v1/game_leaderboard?on_conflict=username`,
        {
          method: "POST",
          headers: {
            ...headers,
            Prefer: "resolution=merge-duplicates,return=representation"
          },
          body: JSON.stringify({
            username,
            total_score: score,
            total_crystals: crystals,
            games_played: 1
          })
        }
      );

      const data = await response.json();
      return res.status(response.status).json(data);
    }

    return res.status(405).json({ error: "Method not allowed" });

  } catch (error) {
    return res.status(500).json({ error: "Server error" });
  }
}
