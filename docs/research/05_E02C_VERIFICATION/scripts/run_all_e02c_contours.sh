#!/usr/bin/env bash
set -euo pipefail

# Unified E-02C Verification Runner
# Run from repository root:
#   bash docs/research/05_E02C_VERIFICATION/scripts/run_all_e02c_contours.sh

SCRIPT_DIR="docs/research/05_E02C_VERIFICATION/scripts"

echo "================================================================"
echo "MMG Next — E-02C Unified Verification Runner"
echo "Host Node:   $(node -v)"
echo "Host Python: $(python3 --version)"
echo "Host tsx:    $(npx --no-install tsx --version 2>/dev/null | head -n 1 || echo 'via npx tsx')"
echo "================================================================"

echo ""
echo "[1/6] Contour 1: Analytical Witnesses vs src/math/mobius.ts"
npx tsx "${SCRIPT_DIR}/contour1_analytical_witnesses.ts"

echo ""
echo "[2/6] Contour 2: Blind 4D Multi-Start LM Search (6,600 starts)"
npx tsx "${SCRIPT_DIR}/contour2_blind_lm_search.ts"

echo ""
echo "[3/6] Contour 2 Audit: Multi-Budget / Damping / Order Sensitivity"
npx tsx "${SCRIPT_DIR}/contour2_sensitivity_audit.ts"

echo ""
echo "[4/6] Contour 3: Discrete 3D Quotient Mesh + Moller-Trumbore"
npx tsx "${SCRIPT_DIR}/contour3_mesh_tri_intersections.ts"

echo ""
echo "[5/6] Contour 3 Audit: Multi-Resolution Convergence & Point-Contact"
npx tsx "${SCRIPT_DIR}/contour3_convergence_and_contact_audit.ts"

echo ""
echo "[6/6] Contour 4: 75-Digit Python Decimal Verification"
python3 "${SCRIPT_DIR}/contour4_high_precision_decimal.py"

echo ""
echo "================================================================"
echo "ALL 6 E-02C VERIFICATION & AUDIT SCRIPTS COMPLETED SUCCESSFULLY"
echo "================================================================"
