"use client"

import { Navigation } from "@/components/navigation"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { ArrowLeft, Save, Beer } from "lucide-react"
import Link from "next/link"
import { useAuth } from "@/lib/auth-context"
import { useParams, useRouter } from "next/navigation"
import { useState, useEffect } from "react"
import {
  generateHoleStrokeAllocation,
  calculateNetScore,
  determineHoleWinner,
  calculateMatchPlayScore,
  calculateBestBallScore,
} from "@/lib/handicap-engine"

export default function MatchScoringPage() {
  const params = useParams()
  const router = useRouter()
  const tripId = params.tripId as string
  const roundId = params.roundId as string
  const matchId = params.matchId as string

  const { getTrip, getRounds, getMatches, getMatchScore, addMatchScore, updateHoleScore } = useAuth()
  const trip = getTrip(tripId)
  const rounds = getRounds(tripId)
  const round = rounds.find((r) => r.id === roundId)
  const matches = getMatches(roundId)
  const match = matches.find((m) => m.id === matchId)

  const [selectedHole, setSelectedHole] = useState(1)
  const [isSaving, setIsSaving] = useState(false)
  const [existingScore, setExistingScore] = useState<any | null>(null)

  useEffect(() => {
    setExistingScore(getMatchScore(matchId))
  }, [matchId, getMatchScore])

  useEffect(() => {
    if (!existingScore) {
      // Initialize with empty holes
      const initialHoles = Array.from({ length: 18 }, (_, i) => ({
        hole: i + 1,
        player1Gross: undefined,
        player2Gross: undefined,
        player3Gross: undefined,
        player4Gross: undefined,
        drinks: 0,
      }))

      addMatchScore({
        matchId,
        holes: initialHoles,
        completedHoles: 0,
      })
    }
  }, [matchId, existingScore, addMatchScore])

  if (!trip || !round || !match) {
    return (
      <div className="min-h-screen bg-background">
        <Navigation />
        <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <p className="text-muted-foreground">Match not found</p>
        </main>
      </div>
    )
  }

  const team1Players = match.team1Players
    .map((id) => trip.participantsList.find((p) => p.id === id))
    .filter(Boolean) as Array<{ id: string; name: string; handicap: number }>

  const team2Players = match.team2Players
    .map((id) => trip.participantsList.find((p) => p.id === id))
    .filter(Boolean) as Array<{ id: string; name: string; handicap: number }>

  const allPlayers = [...team1Players, ...team2Players]

  const matchScore = existingScore || {
    id: "",
    matchId,
    holes: Array.from({ length: 18 }, (_, i) => ({
      hole: i + 1,
      player1Gross: undefined,
      player2Gross: undefined,
      player3Gross: undefined,
      player4Gross: undefined,
      drinks: 0,
    })),
    completedHoles: 0,
    createdAt: "",
    updatedAt: "",
  }

  const holeAllocations = generateHoleStrokeAllocation(team1Players, team2Players, match.format)
  const currentHole = matchScore.holes.find((h) => h.hole === selectedHole)!

  const handleScoreChange = (playerIndex: number, value: string) => {
    const score = value === "" ? undefined : Number.parseInt(value, 10)
    const field = `player${playerIndex + 1}Gross` as keyof typeof currentHole

    updateHoleScore(matchId, selectedHole, {
      [field]: score,
    })
  }

  const handleDrinkChange = (value: string) => {
    const drinks = value === "" ? 0 : Number.parseInt(value, 10)
    updateHoleScore(matchId, selectedHole, { drinks })
  }

  const calculateHoleResults = () => {
    const results: Array<{ hole: number; winner: 0 | 1 | 2; team1Net: number; team2Net: number }> = []

    for (const holeData of matchScore.holes) {
      const allocation = holeAllocations.find((a) => a.hole === holeData.hole)!

      if (match.format === "2v2") {
        // Best Ball scoring
        const p1Gross = holeData.player1Gross || 0
        const p2Gross = holeData.player2Gross || 0
        const p3Gross = holeData.player3Gross || 0
        const p4Gross = holeData.player4Gross || 0

        if (p1Gross === 0 || p2Gross === 0 || p3Gross === 0 || p4Gross === 0) continue

        const p1Net = calculateNetScore(p1Gross, allocation.team1Strokes)
        const p2Net = calculateNetScore(p2Gross, allocation.team1Strokes)
        const p3Net = calculateNetScore(p3Gross, allocation.team2Strokes)
        const p4Net = calculateNetScore(p4Gross, allocation.team2Strokes)

        const { team1BestBall, team2BestBall, winner } = calculateBestBallScore(p1Net, p2Net, p3Net, p4Net)

        results.push({
          hole: holeData.hole,
          winner,
          team1Net: team1BestBall,
          team2Net: team2BestBall,
        })
      } else {
        // 1v1 scoring
        const p1Gross = holeData.player1Gross || 0
        const p2Gross = holeData.player2Gross || 0

        if (p1Gross === 0 || p2Gross === 0) continue

        const p1Net = calculateNetScore(p1Gross, allocation.team1Strokes)
        const p2Net = calculateNetScore(p2Gross, allocation.team2Strokes)

        const winner = determineHoleWinner(p1Net, p2Net)

        results.push({
          hole: holeData.hole,
          winner,
          team1Net: p1Net,
          team2Net: p2Net,
        })
      }
    }

    return results
  }

  const holeResults = calculateHoleResults()
  const matchStatus = calculateMatchPlayScore(holeResults)

  const handleSave = () => {
    setIsSaving(true)
    setTimeout(() => {
      setIsSaving(false)
      router.push(`/trips/${tripId}?tab=rounds`)
    }, 500)
  }

  const currentAllocation = holeAllocations.find((a) => a.hole === selectedHole)!

  return (
    <div className="min-h-screen bg-background">
      <Navigation />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Link
          href={`/trips/${tripId}?tab=rounds`}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Rounds
        </Link>

        <div className="mb-6">
          <h1 className="text-2xl font-bold text-foreground mb-2">Scorecard</h1>
          <p className="text-muted-foreground">
            Round {round.number} - {round.course}
          </p>
          <p className="text-sm text-muted-foreground">{match.format === "2v2" ? "2v2 Best Ball" : "1v1 Singles"}</p>
        </div>

        {/* Match Status */}
        <Card className="border-border/50 mb-6">
          <CardContent className="pt-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-muted-foreground mb-1">Match Status</p>
                <p className="text-2xl font-bold text-primary">{matchStatus.currentStatus}</p>
              </div>
              <div className="flex gap-6 text-right">
                <div>
                  <p className="text-xs text-muted-foreground">Team 1</p>
                  <p className="text-xl font-bold text-foreground">{matchStatus.team1HolesWon}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Tied</p>
                  <p className="text-xl font-bold text-muted-foreground">{matchStatus.tied}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Team 2</p>
                  <p className="text-xl font-bold text-foreground">{matchStatus.team2HolesWon}</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Hole Selector */}
        <Card className="border-border/50 mb-6">
          <CardHeader>
            <CardTitle className="text-lg">Select Hole</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-6 md:grid-cols-9 gap-2">
              {Array.from({ length: 18 }, (_, i) => i + 1).map((hole) => {
                const holeData = matchScore.holes.find((h) => h.hole === hole)!
                const hasScore =
                  holeData.player1Gross !== undefined ||
                  holeData.player2Gross !== undefined ||
                  holeData.player3Gross !== undefined ||
                  holeData.player4Gross !== undefined

                return (
                  <button
                    key={hole}
                    onClick={() => setSelectedHole(hole)}
                    className={`p-3 rounded-lg border text-center transition ${
                      selectedHole === hole
                        ? "border-primary bg-primary text-primary-foreground"
                        : hasScore
                          ? "border-accent bg-accent/10 text-accent hover:border-accent/70"
                          : "border-border hover:border-primary/50 text-foreground"
                    }`}
                  >
                    <div className="font-semibold">{hole}</div>
                  </button>
                )
              })}
            </div>
          </CardContent>
        </Card>

        {/* Score Entry */}
        <Card className="border-border/50">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-lg">Hole {selectedHole}</CardTitle>
                <p className="text-sm text-muted-foreground mt-1">Stroke Index: {currentAllocation.strokeIndex}</p>
              </div>
              <div className="flex items-center gap-2">
                {currentAllocation.team1Strokes > 0 && (
                  <span className="text-xs px-2 py-1 rounded bg-primary/10 text-primary font-medium">
                    Team 1: {currentAllocation.team1Strokes} stroke{currentAllocation.team1Strokes > 1 ? "s" : ""}
                  </span>
                )}
                {currentAllocation.team2Strokes > 0 && (
                  <span className="text-xs px-2 py-1 rounded bg-accent/10 text-accent font-medium">
                    Team 2: {currentAllocation.team2Strokes} stroke{currentAllocation.team2Strokes > 1 ? "s" : ""}
                  </span>
                )}
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Player Scores */}
            <div className="space-y-3">
              {allPlayers.map((player, index) => {
                const field = `player${index + 1}Gross` as keyof typeof currentHole
                const grossScore = currentHole[field] as number | undefined
                const strokesReceived = index < 2 ? currentAllocation.team1Strokes : currentAllocation.team2Strokes
                const netScore = grossScore ? calculateNetScore(grossScore, strokesReceived) : undefined

                return (
                  <div key={player.id} className="flex items-center gap-4 p-3 rounded-lg border border-border">
                    <div className="flex-1">
                      <p className="font-medium text-foreground">{player.name}</p>
                      <p className="text-xs text-muted-foreground">
                        Handicap: {player.handicap} • Team {index < 2 ? "1" : "2"}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div>
                        <label className="text-xs text-muted-foreground block mb-1">Gross</label>
                        <Input
                          type="number"
                          min="1"
                          max="15"
                          value={grossScore || ""}
                          onChange={(e) => handleScoreChange(index, e.target.value)}
                          className="w-16 text-center bg-background"
                          placeholder="-"
                        />
                      </div>
                      {netScore !== undefined && (
                        <div>
                          <label className="text-xs text-muted-foreground block mb-1">Net</label>
                          <div className="w-16 h-10 rounded-lg border border-primary bg-primary/10 flex items-center justify-center font-bold text-primary">
                            {netScore}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>

            {/* Drinks Counter */}
            {round.drinkingMode && (
              <div className="p-4 rounded-lg border border-accent/30 bg-accent/5">
                <div className="flex items-center gap-3">
                  <Beer className="w-5 h-5 text-accent" />
                  <div className="flex-1">
                    <label className="text-sm font-medium text-foreground block">Drinks on this hole</label>
                    <p className="text-xs text-muted-foreground">Track drinking points for this hole</p>
                  </div>
                  <Input
                    type="number"
                    min="0"
                    value={currentHole.drinks || 0}
                    onChange={(e) => handleDrinkChange(e.target.value)}
                    className="w-20 text-center bg-background"
                  />
                </div>
              </div>
            )}

            {/* Navigation */}
            <div className="flex gap-3 pt-4">
              <Button
                variant="outline"
                onClick={() => setSelectedHole(Math.max(1, selectedHole - 1))}
                disabled={selectedHole === 1}
                className="flex-1 bg-transparent"
              >
                Previous Hole
              </Button>
              <Button
                onClick={() => setSelectedHole(Math.min(18, selectedHole + 1))}
                disabled={selectedHole === 18}
                className="flex-1 bg-primary hover:bg-primary/90"
              >
                Next Hole
              </Button>
            </div>

            <Button onClick={handleSave} disabled={isSaving} className="w-full gap-2 bg-accent hover:bg-accent/90">
              <Save className="w-4 h-4" />
              {isSaving ? "Saving..." : "Save & Exit"}
            </Button>
          </CardContent>
        </Card>
      </main>
    </div>
  )
}
