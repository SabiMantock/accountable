import { Outlet } from "react-router";
import { QueryState } from "../../ui/QueryState";
import { useConfig, useMe, useSession } from "./api";
import { NameScreen } from "./NameScreen";
import { SignInScreen } from "./SignInScreen";

/**
 * The gate in front of every page. Until it knows the session and the person, it draws
 * only the page background, so neither the sign-in screen nor the top bar flashes. Then
 * it shows the sign-in screen, the name screen or the page, and leaves the address alone.
 */
export function SignedIn() {
  const config = useConfig();
  const session = useSession(config.data);
  const signedIn = session.data === "signedIn";
  const me = useMe(signedIn);

  const failed = [config, session, ...(signedIn ? [me] : [])].find((query) => query.isError);
  if (failed) {
    return (
      <main>
        <QueryState queries={[failed]}>{() => null}</QueryState>
      </main>
    );
  }
  if (!config.data || !session.data) return null;
  if (!signedIn) return <SignInScreen config={config.data} ended={session.data === "ended"} />;
  if (!me.data) return null;
  if (!me.data.name) return <NameScreen />;
  return <Outlet />;
}
