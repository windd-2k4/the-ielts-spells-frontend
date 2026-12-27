[CmdletBinding()]
param(
  [string]$SourceRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
)

$ErrorActionPreference = 'Stop'
$source = [IO.Path]::GetFullPath($SourceRoot)

function Assert-Feature([string]$RelativePath, [string]$Pattern, [string]$Feature) {
  $path = Join-Path $source $RelativePath
  if (-not (Test-Path -LiteralPath $path) -or (Get-Content -LiteralPath $path -Raw) -notmatch $Pattern) {
    throw "Deployment blocked: $Feature is missing from $RelativePath. Use the current source or update this guard with the replacement implementation."
  }
}

function Assert-AbsentFeature([string]$RelativePath, [string]$Pattern, [string]$Feature) {
  $path = Join-Path $source $RelativePath
  if (-not (Test-Path -LiteralPath $path) -or (Get-Content -LiteralPath $path -Raw) -match $Pattern) {
    throw "Deployment blocked: $Feature has returned in $RelativePath."
  }
}

# A prior full-image deployment was built from an older snapshot and removed
# these fixes. Fail before upload if a future release source drops them again.
Assert-Feature 'apps\main-web\src\features\reading\ReadingAnnotations.tsx' 'function questionSelectionAnchors' 'Multi-surface question highlighting'
Assert-Feature 'apps\main-web\src\features\reading\ReadingAnnotations.tsx' '(?s)const detectQuestionSelection = .*?window\.setTimeout\(\(\) => \{\s*if \(!questionHasSelection\(\)\)' 'First-drag question toolbar'
Assert-Feature 'apps\main-web\src\features\reading\ReadingQuestionGroup.tsx' 'data-answer-drag-handle' 'Selectable matching options'
Assert-Feature 'apps\main-web\src\features\reading\ReadingQuestionGroup.tsx' 'renderQuestionText\?\.\(titleText' 'Highlightable question group titles'
Assert-Feature 'apps\main-web\src\features\reading\ReadingAttemptPlayer.module.css' '(?s)\.matchingOptionPill\s*\{\s*user-select:\s*text' 'Matching option text selection'
Assert-AbsentFeature 'apps\main-web\src\features\student-hub\StudentTopbar.tsx' 'AI_EXAMINER|AI Speaking Examiner' 'AI Examiner topbar link'
Assert-Feature 'apps\main-web\src\app\student\speaking\attempts\[attemptId]\examiner\page.tsx' 'SpeakingExaminerPlayer' 'AI Examiner attempt route'

Write-Host 'Release feature guard: OK'
