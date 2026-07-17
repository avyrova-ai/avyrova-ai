import { sendWidgetMessage, PublicWidgetError } from "@/src/widget/public-widget-service";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Methods":"POST, OPTIONS","Access-Control-Allow-Headers":"Content-Type"};
export async function OPTIONS(){return new Response(null,{headers});}
export async function POST(request:Request){try{return Response.json(await sendWidgetMessage(await request.json(),request.headers.get("origin")),{headers});}catch(error){const status=error instanceof PublicWidgetError?error.status:400;return Response.json({error:error instanceof Error?error.message:"Chat is unavailable."},{status,headers});}}
