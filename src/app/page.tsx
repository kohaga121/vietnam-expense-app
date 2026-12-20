import ExpenseApp from "./components/ExpenseApp";
import { getStorageMode, readDatabase } from "@/lib/storage";
import { buildTripSummary } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const db = await readDatabase();
  const summary = buildTripSummary(db.expenses, db.settings);

  return (
    <ExpenseApp
      initialSettings={db.settings}
      initialSummary={summary}
      storageMode={getStorageMode()}
      telegramConfigured={Boolean(process.env.TELEGRAM_BOT_TOKEN)}
    />
  );
}
