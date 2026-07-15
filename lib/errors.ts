export type DomainErrorCode="UNAUTHORIZED"|"FORBIDDEN"|"NOT_FOUND"|"VALIDATION_FAILED"|"USAGE_LIMIT_REACHED"|"CONFLICT"|"DATABASE_FAILURE";
export class DomainError extends Error{constructor(public readonly code:DomainErrorCode,message:string,public readonly status:number,options?:{cause?:unknown}){super(message,options);this.name="DomainError"}}
export const unauthorized=()=>new DomainError("UNAUTHORIZED","Authentication is required",401);
export const forbidden=()=>new DomainError("FORBIDDEN","You do not have permission to perform this action",403);
export const notFound=(entity="Record")=>new DomainError("NOT_FOUND",`${entity} was not found`,404);
export const validationFailed=(message="The submitted data is invalid")=>new DomainError("VALIDATION_FAILED",message,400);
export const conflict=(message="This record conflicts with an existing record")=>new DomainError("CONFLICT",message,409);
export const databaseFailure=(cause?:unknown)=>new DomainError("DATABASE_FAILURE","The request could not be completed",500,{cause});
export const usageLimitReached=()=>new DomainError("USAGE_LIMIT_REACHED","The AI conversation allowance is exhausted",402);
