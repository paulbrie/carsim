// The arm sim's page (#359, a preview), at /arm and, with a saved network on show, at /arm/<id> (#364: the link a Share
// button gives). Its networks are saved on the server (#362). What it simulates is lib/arm/core.mjs, and the figures in the
// text below are read from it.
import { Bot, Hand, Sparkles } from 'lucide-react';
import { auth } from '@/auth';
import { SiteNav } from '@/components/site-nav';
import { SiteFooter } from '@/components/site-footer';
import { ArmSimView, type SharedArmNet } from '@/components/arm-sim';
import { withBase } from '@/lib/base-path';
import { ARM, ARMS, GRIP_N, INPUTS, TASKS, taskName, type TaskKey } from '@/lib/arm/core.mjs';
import aeroGrab from '@/lib/arm/networks/aero-grab.json';
import aeroTray from '@/lib/arm/networks/aero-tray.json';

/** The page; shared: the saved network the link opened (app/arm/[id]/page.tsx), its maker's name as this visitor may see it. */
export async function ArmPage({ shared = null }: { shared?: SharedArmNet | null }) {
  const session = await auth();
  const user = session?.user ? { name: session.user.name ?? 'Driver', image: session.user.image ?? null, admin: session.user.admin } : null;
  const reachCm = Math.round((ARM.L1 + ARM.L2) * 100), B = ARMS.b601, bReachCm = Math.round((B.L1 + B.L2) * 100);

  return (
    <div className="relative overflow-x-clip">
      <div aria-hidden className="grid-fade pointer-events-none absolute inset-0 h-[700px]" />
      <SiteNav user={user} />
      <main className="relative mx-auto max-w-7xl px-4 pt-10 sm:px-6 sm:pt-14">
        <p className="eyebrow text-tnn">Preview · a second simulator</p>
        <h1 className="display mt-3 max-w-4xl text-4xl text-balance sm:text-6xl">An arm that learns to grab.</h1>
        <p className="mt-4 max-w-3xl text-lg text-pretty text-muted-foreground">
          The same idea as the cars, on a table: a network of about a hundred weights moves an arm, shuts its fingers on a cube and lifts it. Three arms: a desk arm, a real one you can buy, Seeed Studio’s reBot Arm B601-RS, and the same arm with a five-fingered hand.
          Nothing is glued. The cube is held by friction, and it slips when it is squeezed badly or swung too hard. The physics is MuJoCo, the simulator robot learning is done with.
        </p>

        {shared && (
          <p className="mt-6 text-sm text-muted-foreground">
            Shared with you: <span className="font-medium text-tnn">{shared.name}</span> by {shared.by}, for {ARMS[shared.net.arm ?? 'desk'].name} · {taskName(shared.net)}.
          </p>
        )}
        <div className={shared ? 'mt-4' : 'mt-8'}><ArmSimView signedIn={!!user} shared={shared} /></div>
        {/* the agent bridge (#363): an agent paired from the button in the right column trains here (public/sim/bridge.js) */}
        <script type="module" async src={withBase('/sim/bridge.js')} />

        <section aria-labelledby="ways" className="mt-14 grid gap-5 md:grid-cols-3">
          <h2 id="ways" className="sr-only">Three ways to use it</h2>
          {[
            { Icon: Bot, tone: 'text-tnn', title: 'Watch', text: 'A trained network takes the exam: the same placements of the cubes for everyone, one after the other.' },
            { Icon: Hand, tone: 'text-human', title: 'By hand', text: 'The same placements with your keyboard. The corner of the picture shows what the network needed for the one you are on.' },
            { Icon: Sparkles, tone: 'text-tnn', title: 'Train', text: 'A network from nothing, in this browser, on several cores. Evolution, as in the car lab: 16 variations a generation, the better ones show the way.' },
          ].map(({ Icon, tone, title, text }) => (
            <div key={title} className="panel p-5">
              <Icon className={`size-5 ${tone}`} aria-hidden />
              <h3 className="heading mt-3 text-lg">{title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{text}</p>
            </div>
          ))}
        </section>

        <section aria-labelledby="sees" className="mt-14 grid gap-8 lg:grid-cols-2">
          <div>
            <h2 id="sees" className="heading text-2xl">What a network is shown</h2>
            <p className="mt-2 text-muted-foreground">Numbers, 60 times a second. No camera: it is told where the cube to move now is. For the tray and the stack it is given two notes, as a car’s network is given the line and the pace: which way to go over the table, and what height to be at. It still sets the speeds and decides when to shut and open the fingers.</p>
            <div className="panel mt-4 overflow-x-auto p-0">
              <table className="w-full text-left text-sm">
                <thead><tr className="eyebrow text-[0.62rem] text-muted-foreground/80"><th scope="col" className="px-4 py-2.5 font-medium">Input</th><th scope="col" className="px-4 py-2.5 font-medium">Numbers</th><th scope="col" className="px-4 py-2.5 font-medium">What it is</th></tr></thead>
                <tbody>
                  {[...new Set([...TASKS.grab.inputs, ...TASKS.tray.inputs])].map(id => (
                    <tr key={id} className="border-t border-white/6 align-top">
                      <th scope="row" className="px-4 py-2.5 font-medium whitespace-nowrap">{INPUTS[id].name}</th>
                      <td className="num px-4 py-2.5 text-muted-foreground">{INPUTS[id].n}</td>
                      <td className="px-4 py-2.5 text-muted-foreground">{INPUTS[id].about}{!TASKS.tray.inputs.includes(id) ? ' (Pick up)' : !TASKS.grab.inputs.includes(id) ? ' (Into the tray, Stack four)' : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <div>
            <h2 className="heading text-2xl">What it does, and how it is scored</h2>
            <ul className="mt-3 space-y-3 text-muted-foreground">
              <li><span className="font-medium text-foreground">Four outputs.</span> Move the hand outwards, upwards and sideways (up to {ARM.hand * 100} cm a second), and shut or open the fingers. The arm’s motors follow as fast as they can; a network can also be trained to drive each motor itself, which is harder.</li>
              <li><span className="font-medium text-foreground">The desk arm.</span> A base that turns, a shoulder, an elbow and a hand that hangs straight down: {reachCm} cm from shoulder to wrist at full stretch. Every joint has a motor that follows its order as its strength and the arm’s weight let it. The two fingers are geared together and close with at most {GRIP_N} newtons each.</li>
              <li>
                <span className="font-medium text-foreground">The reBot Arm B601-RS.</span> Built from the model its makers publish (<a className="underline underline-offset-2 hover:text-foreground" href="https://github.com/Seeed-Projects/reBot-DevArm" rel="noopener noreferrer" target="_blank">Seeed-Projects/reBot-DevArm</a>, CERN-OHL-W): every link’s length, measured mass and inertia, its joints’ ranges, its motors’ peak torques (36 N·m at the waist, shoulder and elbow, 14 at the wrist).
                {' '}{bReachCm} cm from shoulder to wrist, the hand at up to {B.hand * 100} cm a second (its joints at {B.speed[0]} rad/s, the top of Seeed’s own web console), fingers of {B.gripN} N.
                {' '}Its wrist bends at most 90°, so with the hand straight down the forearm can’t point up much: on a 12 cm riser, it reaches every cube and stacks four.
                {' '}A network is trained for one arm; the desk arm’s, put on this one as it is, still picks up 13 of 20.
              </li>
              <li>
                <span className="font-medium text-foreground">The reBot Arm with the Aero Hand.</span> The same arm with a hand of five fingers instead of its gripper: the Aero Hand Open (TetherIA, now Chestnut Robotics; open-source, about $600 built), from the model in Google DeepMind’s MuJoCo Menagerie (<a className="underline underline-offset-2 hover:text-foreground" href="https://github.com/google-deepmind/mujoco_menagerie/tree/main/tetheria_aero_hand_open" rel="noopener noreferrer" target="_blank">tetheria_aero_hand_open</a>, Apache-2.0): its 16 joints, 7 motors pulling cables over pulleys, the springs that open it.
                {' '}Its motors pull at most 66 N on a cable (about {ARMS.aero.gripN} N at a fingertip) and shut it in 0.4 s. It is held palm down and takes a cube from above, the thumb against the four fingers; one output shuts it all.
                {' '}Its fingertips curl under what it holds, so it lets a cube go from up to 2.5 cm above its place (a gripper sets it down), and it can’t stack: a cube can’t sit flat on another with fingertips under it.
                {' '}The networks that come with it pick up {aeroGrab.exam.done} of 20 and put {aeroTray.exam.done} of 20 in the tray.
              </li>
              <li><span className="font-medium text-foreground">The scenarios.</span> {(Object.keys(TASKS) as TaskKey[]).map((k, i) => <span key={k}>{i > 0 && ' '}<span className="text-foreground">{TASKS[k].name}</span>: {TASKS[k].about.replace(/\.$/, '')} ({TASKS[k].limit} s, {TASKS[k].exam} placements).</span>)} <span className="text-foreground">Your own</span>: cubes, boxes, balls and cylinders of the sizes and colours you choose, trays where you want them, and rules for which goes where (“red → A”, “ball → B”).</li>
              <li><span className="font-medium text-foreground">The exam.</span> The score is how many placements it managed, then the time they took; a failed one counts its whole limit.</li>
              <li><span className="font-medium text-foreground">The same everywhere.</span> A network’s exam gives the same numbers in this browser and on a server, to the millisecond.</li>
            </ul>
            <p className="mt-5 rounded-xl border border-white/8 bg-white/3 px-4 py-3 text-sm text-muted-foreground">
              This is a preview. Signed in, you can save the networks you train and load anyone’s; there is no leaderboard for the arm yet, and a trained network can also be downloaded as a file. Networks come with the scenarios for each arm (the hand: Pick up and Into the tray), and one for your own scenarios.
            </p>
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
