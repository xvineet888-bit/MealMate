import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import NotificationBell from "@/components/NotificationBell";

export default async function Header() {
  const supabase = await createClient();
  const { data: { user } } = supabase
    ? await supabase.auth.getUser()
    : { data: { user: null } };

  return (
    <header className="site-header">
      <div className="container header-inner">
        <Link href="/" className="brand">
          MealMate<span>.</span>
          <small>FIND YOUR EVERYDAY MEAL</small>
        </Link>
        <nav>
          <Link href="/providers?type=tiffin">Tiffin services</Link>
          <Link href="/providers?type=cook">Home cooks</Link>
          <Link href="/for-providers">List your service</Link>
          {user ? (
            <>
              <NotificationBell userId={user.id} />
              <Link className="nav-dashboard" href="/dashboard">My dashboard</Link>
              <form action="/auth/sign-out" method="post">
                <button className="nav-auth-button" type="submit">Sign out</button>
              </form>
            </>
          ) : (
            <>
              <Link href="/login">Log in</Link>
              <Link className="nav-dashboard" href="/signup">Sign up</Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
