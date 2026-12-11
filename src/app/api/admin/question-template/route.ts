import { getAdmin } from "@/lib/auth";
import { toCsv } from "@/lib/csv";
import { IMPORT_COLUMNS, IMPORT_EXAMPLE } from "@/lib/question-import";

export async function GET() {
  if (!(await getAdmin())) return new Response("Unauthorized", { status: 401 });
  return new Response(toCsv([[...IMPORT_COLUMNS], ...IMPORT_EXAMPLE]), {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": 'attachment; filename="aplus-questions-template.csv"',
      "cache-control": "no-store",
    },
  });
}
