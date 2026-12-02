import { requirePublicApiUser } from "@/lib/api/public-auth";
import { publicResponse } from "@/lib/api/public-response";
import { unavailable } from "@/lib/discovery/errors";

export async function GET() {
  return publicResponse(async () => {
    const { client } = await requirePublicApiUser();
    const { data, error } = await client.rpc("my_time_credits");
    if (error || !data) throw unavailable();
    return data;
  });
}
