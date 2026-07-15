import { forgotPasswordAction } from "@/actions/auth";import { AuthForm } from "@/components/auth-form";
export default function ForgotPasswordPage(){return <AuthForm mode="forgot" action={forgotPasswordAction}/>}
