import { requirePublicApiUser } from "@/lib/api/public-auth";
import { publicResponse } from "@/lib/api/public-response";
import { unavailable } from "@/lib/discovery/errors";

export async function GET() {
  return publicResponse(async () => {
    const { client } = await requirePublicApiUser();
    const { data, error } = await client.rpc("get_my_notifications");
    if (error || !Array.isArray(data)) throw unavailable();
    return data.map(({ avatar_path, ...notification }) => ({
      ...notification,
      avatar_url: avatar_path ? client.storage.from("avatars").getPublicUrl(avatar_path).data.publicUrl : null,
    }));
  });
}
