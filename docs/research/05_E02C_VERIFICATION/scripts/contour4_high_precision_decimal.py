#!/usr/bin/env python3
"""
E-02C Independent Verification — Contour 4: 75-Digit Arbitrary-Precision Verification
(Pure Python stdlib `decimal.Decimal`, prec = 75, zero TypeScript code shared)

Part A: Independently verifies all 7 extreme Branch III / orthogonality cases from
        E02B_NUMERICAL_RESULTS.md Section 4 at 75-digit decimal precision.
Part B: Independently verifies the new E02B-C11 2nd-order and 3rd-order normal
        separation formulas (E8), (E9), (E11), (E12) in both isotropic and
        anisotropic (1.7, 0.6, 2.3) regimes via 75-digit Newton solves of the
        exact implicit sheet equations (E1) and (E2).

Run from repository root:
  python3 docs/research/05_E02C_VERIFICATION/scripts/contour4_high_precision_decimal.py
"""

from decimal import Decimal, getcontext
import json
from pathlib import Path
import sys

getcontext().prec = 75
D = Decimal


def atan_dec(x: Decimal) -> Decimal:
    """High-precision atan(x) for |x| <= 1 via Taylor series."""
    term = x
    s = x
    x2 = x * x
    k = 1
    while True:
        term = -term * x2
        add = term / D(2 * k + 1)
        if abs(add) < D("1e-74"):
            break
        s += add
        k += 1
    return s


def pi_dec() -> Decimal:
    """Machin's formula for pi to ~75 decimal digits."""
    return D(4) * (D(4) * atan_dec(D(1) / D(5)) - atan_dec(D(1) / D(239)))


PI = pi_dec()
TWO_PI = D(2) * PI


def sin_dec(x: Decimal) -> Decimal:
    """High-precision sin(x) with range reduction to [-pi, pi]."""
    x = x % TWO_PI
    if x > PI:
        x -= TWO_PI
    term = x
    s = x
    x2 = x * x
    k = 1
    while True:
        term = -term * x2 / D((2 * k) * (2 * k + 1))
        if abs(term) < D("1e-74"):
            break
        s += term
        k += 1
    return s


def cos_dec(x: Decimal) -> Decimal:
    """High-precision cos(x) with range reduction to [-pi, pi]."""
    x = x % TWO_PI
    if x > PI:
        x -= TWO_PI
    term = D(1)
    s = D(1)
    x2 = x * x
    k = 1
    while True:
        term = -term * x2 / D((2 * k - 1) * (2 * k))
        if abs(term) < D("1e-74"):
            break
        s += term
        k += 1
    return s


def tan_dec(x: Decimal) -> Decimal:
    return sin_dec(x) / cos_dec(x)


def eval_pos_and_normal(
    u: Decimal, v: Decimal, R: Decimal, W: Decimal, n: int, phi: Decimal
):
    w = W / D(2)
    q = w * v
    k = D(n) / D(2)
    th = k * (u + phi)
    cu, su = cos_dec(u), sin_dec(u)
    ct, st = cos_dec(th), sin_dec(th)
    A = R + q * ct
    pos = (A * cu, A * su, q * st)

    Au = -q * k * st
    Av = w * ct
    ru = (Au * cu - A * su, Au * su + A * cu, q * k * ct)
    rv = (Av * cu, Av * su, w * st)
    cx = ru[1] * rv[2] - ru[2] * rv[1]
    cy = ru[2] * rv[0] - ru[0] * rv[2]
    cz = ru[0] * rv[1] - ru[1] * rv[0]
    nrm = (cx * cx + cy * cy + cz * cz).sqrt()
    normal = (cx / nrm, cy / nrm, cz / nrm)
    return pos, normal


def norm3(v):
    return (v[0] * v[0] + v[1] * v[1] + v[2] * v[2]).sqrt()


def sub3(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def dot3(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def cross3(a, b):
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def run_part_a_e02b_cases():
    R = D("2.0")
    phi = D("0.37")
    cases = [
        (2, D("2.00000001"), "0.5", lambda m, w: D("0.5") * (w - R)),
        (2, D("2.5"), "1e-7", lambda m, w: D("1e-7") * (w - R)),
        (4, D("4.0"), "1.0", lambda m, w: D("1.0") * (w - R)),
        (
            4,
            D("5.0"),
            "delta_ortho = 2/sqrt(3) * R",
            lambda m, w: (D(m) * R) / (D(m * m - 1)).sqrt(),
        ),
        (6, D("2.5"), "0.6", lambda m, w: D("0.6") * (w - R)),
        (8, D("6.0"), "1.0", lambda m, w: D("1.0") * (w - R)),
        (10, D("2.00000001"), "1.0", lambda m, w: D("1.0") * (w - R)),
    ]

    results = []
    for n, wr, delta_label, delta_fn in cases:
        m = n // 2
        W = wr * R
        w = W / D(2)
        delta = delta_fn(m, w)
        l = 1 % m
        u1 = (D(l) * PI / D(m) - phi) % TWO_PI
        u2 = (u1 + PI) % TWO_PI
        sgn_l = D(1) if l % 2 == 0 else D(-1)
        sgn_m = D(1) if m % 2 == 0 else D(-1)
        q1 = -sgn_l * (R + delta)
        q2 = -sgn_l * sgn_m * (R - delta)
        v1 = q1 / w
        v2 = q2 / w

        p1, n1 = eval_pos_and_normal(u1, v1, R, W, n, phi)
        p2, n2 = eval_pos_and_normal(u2, v2, R, W, n, phi)

        pos_diff = norm3(sub3(p1, p2))
        z_max = max(abs(p1[2]), abs(p2[2]))
        num_sin = norm3(cross3(n1, n2))
        denom = (
            (delta * delta + D(m * m) * (R + delta) * (R + delta))
            * (delta * delta + D(m * m) * (R - delta) * (R - delta))
        ).sqrt()
        pred_sin = (D(2 * m) * delta * delta) / denom
        sin_err = abs(num_sin - pred_sin)
        abs_dot = abs(dot3(n1, n2))

        results.append(
            {
                "n": n,
                "W_over_R": str(wr),
                "deltaLabel": delta_label,
                "posDiff": f"{pos_diff:.2e}",
                "absZ": f"{z_max:.2e}",
                "sinAlpha": f"{num_sin:.4e}",
                "sinAlphaErr": f"{sin_err:.2e}",
                "absDot": f"{abs_dot:.2e}",
            }
        )
    return results


def solve_sheet_eps(
    sign_x: Decimal,
    X: Decimal,
    zeta: Decimal,
    R: Decimal,
    m: int,
    theta0: Decimal,
) -> Decimal:
    """75-digit Newton solver for exact implicit sheet equation (E1)/(E2)."""
    ct0 = cos_dec(theta0)
    eps = D(0)
    for _ in range(40):
        c_e = cos_dec(eps)
        s_e = sin_dec(eps)
        sec_e = D(1) / c_e
        ang = theta0 + D(m) * eps
        s_a = sin_dec(ang)
        c_a = cos_dec(ang)
        s_me = sin_dec(D(m) * eps)
        c_me = cos_dec(D(m) * eps)

        F = (R / ct0) * s_me - sign_x * X * sec_e * s_a + zeta * c_a
        dF = (
            (R / ct0) * D(m) * c_me
            - sign_x * X * (sec_e * (s_e / c_e) * s_a + sec_e * D(m) * c_a)
            - zeta * D(m) * s_a
        )
        step = F / dF
        eps -= step
        if abs(step) < D("1e-70"):
            break
    return eps


def solve_sheet_f(
    sign_x: Decimal,
    X: Decimal,
    zeta: Decimal,
    R: Decimal,
    m: int,
    theta0: Decimal,
) -> Decimal:
    eps = solve_sheet_eps(sign_x, X, zeta, R, m, theta0)
    return X * tan_dec(eps)


def solve_orthogonal_X(
    sign_x: Decimal,
    X_aniso: Decimal,
    zeta: Decimal,
    R: Decimal,
    m: int,
    theta0: Decimal,
    rho: Decimal,
    alpha: Decimal,
) -> tuple[Decimal, Decimal]:
    """Solve rho * X + alpha * f_i(X, zeta) = X_aniso to ~72 digits for true orthogonal projection."""
    X = X_aniso / rho
    f_val = D(0)
    for _ in range(25):
        f_val = solve_sheet_f(sign_x, X, zeta, R, m, theta0)
        X_next = (X_aniso - alpha * f_val) / rho
        if abs(X_next - X) < D("1e-71"):
            X = X_next
            f_val = solve_sheet_f(sign_x, X, zeta, R, m, theta0)
            break
        X = X_next
    return X, f_val


def run_part_b_e02b_c11_cases():
    R = D("2.0")
    phi = D("0.37")
    sx, sy, sz = D("1.7"), D("0.6"), D("2.3")
    X = D("1e-12")

    cases = [
        (2, D("1.5"), D("0")),
        (2, D("-1.5"), D("0")),
        (4, D("1.0"), D("0")),
        (6, D("-1.0"), D("0")),
        (2, D("1.5"), D("1e-12")),
        (2, D("0"), D("1e-12")),
        (4, D("0"), D("-1e-12")),
    ]

    results = []
    for n, z0, zeta in cases:
        m = n // 2
        # theta0 = atan(-z0 / R)
        ratio = -z0 / R
        if abs(ratio) <= D(1):
            theta0 = atan_dec(ratio)
        else:
            theta0 = (PI / D(2) if ratio > 0 else -PI / D(2)) - atan_dec(D(1) / ratio)

        u1 = (theta0 / D(m) - phi) % TWO_PI
        f1_iso = solve_sheet_f(D(1), X, zeta, R, m, theta0)
        f2_iso = solve_sheet_f(D(-1), X, zeta, R, m, theta0)
        df_exact = f1_iso - f2_iso

        if z0 != 0:
            df_lead = -(D(2) * z0) / (D(m) * (R * R + z0 * z0)) * X * X
        else:
            df_lead = -(D(2) / (D(m) * R * R)) * X * X * zeta

        rel_iso = abs(df_exact - df_lead) / abs(df_exact)

        # Anisotropic frame at u1:
        # T_r = (sx*cos(u1), sy*sin(u1), 0) / rho
        # N_aniso = (-sy*sin(u1), sx*cos(u1), 0) / rho
        # Lambda * e_phi = alpha * T_r + beta * N_aniso
        cu1, su1 = cos_dec(u1), sin_dec(u1)
        rho = (sx * sx * cu1 * cu1 + sy * sy * su1 * su1).sqrt()
        alpha = ((sy * sy - sx * sx) * su1 * cu1) / rho
        beta = (sx * sy) / rho

        X_aniso = rho * X
        z_aniso = sz * z0
        zeta_aniso = sz * zeta

        # 1) Oblique anisotropic projection (fixed isotropic X)
        dh_exact_aniso_oblique = beta * df_exact

        # 2) True orthogonal anisotropic projection (fixed tangent-plane coordinate X_aniso)
        X1_orth, f1_orth = solve_orthogonal_X(
            D(1), X_aniso, zeta, R, m, theta0, rho, alpha
        )
        X2_orth, f2_orth = solve_orthogonal_X(
            D(-1), X_aniso, zeta, R, m, theta0, rho, alpha
        )
        dh_exact_aniso_orth = beta * (f1_orth - f2_orth)
        orth_tangential_res = max(
            abs(rho * X1_orth + alpha * f1_orth - X_aniso),
            abs(rho * X2_orth + alpha * f2_orth - X_aniso),
        )

        if z0 != 0:
            dh_lead_aniso = (
                -(D(2) * sx * sy * sz * z_aniso)
                / (D(m) * (sz * sz * R * R + z_aniso * z_aniso) * (rho ** 3))
                * (X_aniso ** 2)
            )
        else:
            dh_lead_aniso = (
                -(D(2) * sx * sy)
                / (D(m) * R * R * sz * (rho ** 3))
                * (X_aniso ** 2)
                * zeta_aniso
            )

        rel_aniso_oblique = abs(dh_exact_aniso_oblique - dh_lead_aniso) / abs(
            dh_exact_aniso_oblique
        )
        rel_aniso_orth = abs(dh_exact_aniso_orth - dh_lead_aniso) / abs(
            dh_exact_aniso_orth
        )
        rel_orth_vs_oblique = abs(
            dh_exact_aniso_orth - dh_exact_aniso_oblique
        ) / abs(dh_exact_aniso_orth)

        results.append(
            {
                "n": n,
                "m": m,
                "z0": str(z0),
                "zeta": str(zeta),
                "X": str(X),
                "dfExactIso": f"{df_exact:.26e}",
                "relErrIso": f"{rel_iso:.2e}",
                "relErrAnisoOblique": f"{rel_aniso_oblique:.2e}",
                "relErrAnisoOrthogonal": f"{rel_aniso_orth:.2e}",
                "relDiffOrthVsOblique": f"{rel_orth_vs_oblique:.2e}",
                "orthTangentialRes": f"{orth_tangential_res:.2e}",
            }
        )
    return results


def main():
    part_a = run_part_a_e02b_cases()
    part_b = run_part_b_e02b_c11_cases()

    output = {
        "contour": "Contour 4 — 75-Digit Python Decimal Verification (with Orthogonal Anisotropic Audit)",
        "runtime": {
            "python": sys.version.split()[0],
            "decimalPrecision": getcontext().prec,
        },
        "partA_E02B_BranchIII_and_Orthogonality": part_a,
        "partB_E02B_C11_Isotropic_and_Anisotropic": part_b,
    }

    out_path = Path(
        "docs/research/05_E02C_VERIFICATION/results/contour4_results.json"
    )
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(output, indent=2) + "\n", encoding="utf-8")

    print("=== Contour 4 Part A (E-02B, prec=75) ===")
    for row in part_a:
        print(row)
    print("=== Contour 4 Part B (E02B-C11, prec=75) ===")
    for row in part_b:
        print(row)
    print(f"Saved: {out_path}")


if __name__ == "__main__":
    main()
