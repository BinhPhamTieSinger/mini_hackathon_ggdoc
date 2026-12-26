import { reply } from "@/lib/http";
import { createSample } from "@/lib/service";

export const POST = () => reply(createSample);
