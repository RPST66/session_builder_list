import NavPills from './components/NavPills'

export default function HomePage() {
  return (
    <main className="min-h-screen bg-white">
      {/* Everything aligned to the yellow block edges */}
      <div className="min-h-screen flex flex-col px-[75px] py-10">
        {/* Header stays like other pages: title left, pills right */}
        <header className="flex items-start justify-between">
          <h1 className="text-2xl font-semibold tracking-tight">LIST BOARD</h1>
          <NavPills />
        </header>

        {/* Yellow block (no border, no rounded corners) */}
        <section className="mt-8 flex-1">
          <div
            className="relative w-full"
            style={{
              // Always visible, always stays on screen
              height: 'calc(100vh - 220px)',
              background:
                'radial-gradient(1200px 700px at 55% 35%, #FFC400 0%, #F7B500 55%, #E9A800 100%)',
            }}
          >
            {/* LIST centered, big, white, Helvetica Medium */}
            <div className="absolute inset-0 flex items-center justify-center">
              <div
                style={{
                  color: '#ffffff',
                  fontFamily: '"Helvetica Neue", Helvetica, Arial, sans-serif',
                  fontWeight: 500, // Medium
                  textTransform: 'uppercase',
                  letterSpacing: '0.02em',
                  lineHeight: 0.9,
                  // Approx: word spans ~75% viewport width
                  fontSize: 'clamp(160px, 26vw, 420px)',
                }}
              >
                LIST
              </div>
            </div>
          </div>
        </section>

        {/* Bottom-left copy (shifted right so it won’t sit under the dev “N” bubble) */}
        <footer className="mt-6 pb-6 pl-16">
          <div className="text-sm text-gray-900">
            <div className="font-medium">Quick access</div>
            <div className="mt-1 text-gray-600">
              Use the menu to manage Students and Sessions.
            </div>
          </div>
        </footer>
      </div>
    </main>
  )
}
