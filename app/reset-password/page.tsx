import { resetPasswordAction } from "@/actions/auth";import { AuthForm } from "@/components/auth-form";
export default function ResetPasswordPage(){return <AuthForm mode="reset" action={resetPasswordAction}/>}
