"""Pure-Python ISO/IEC 18004 QR Code generator (Byte mode, ECC Level M, Versions 1-8)."""

from __future__ import annotations

from typing import Final

# (total_codewords, ecc_per_block, num_blocks_g1, data_cw_g1, num_blocks_g2, data_cw_g2) for ECC Level M
_VERSION_SPEC_M: Final[dict[int, tuple[int, int, int, int, int, int]]] = {
    1: (26, 10, 1, 16, 0, 0),
    2: (44, 16, 1, 28, 0, 0),
    3: (70, 26, 1, 44, 0, 0),
    4: (100, 18, 2, 32, 0, 0),
    5: (134, 24, 2, 43, 0, 0),
    6: (172, 16, 4, 27, 0, 0),
    7: (196, 18, 4, 31, 0, 0),
    8: (242, 22, 2, 38, 2, 39),
}

_ALIGNMENT_POSITIONS: Final[dict[int, tuple[int, ...]]] = {
    1: (),
    2: (6, 18),
    3: (6, 22),
    4: (6, 26),
    5: (6, 30),
    6: (6, 34),
    7: (6, 22, 38),
    8: (6, 24, 42),
}

# GF(256) tables with primitive polynomial 0x11D
_EXP: Final[list[int]] = [0] * 512
_LOG: Final[list[int]] = [0] * 256
_x = 1
for _i in range(255):
    _EXP[_i] = _x
    _EXP[_i + 255] = _x
    _LOG[_x] = _i
    _x <<= 1
    if _x & 0x100:
        _x ^= 0x11D


def _gf_mul(a: int, b: int) -> int:
    if a == 0 or b == 0:
        return 0
    return _EXP[_LOG[a] + _LOG[b]]


def _rs_generator(degree: int) -> list[int]:
    poly = [1]
    for i in range(degree):
        root = _EXP[i]
        nxt = [0] * (len(poly) + 1)
        for j, coeff in enumerate(poly):
            nxt[j] ^= coeff
            nxt[j + 1] ^= _gf_mul(coeff, root)
        poly = nxt
    return poly


def _rs_remainder(data: list[int], ecc_len: int) -> list[int]:
    gen = _rs_generator(ecc_len)
    res = list(data) + [0] * ecc_len
    for i in range(len(data)):
        factor = res[i]
        if factor != 0:
            for j, g in enumerate(gen):
                res[i + j] ^= _gf_mul(g, factor)
    return res[len(data) :]


def _choose_version(byte_len: int) -> int:
    for v in range(1, 9):
        _, _, g1_n, g1_k, g2_n, g2_k = _VERSION_SPEC_M[v]
        capacity_bytes = (g1_n * g1_k + g2_n * g2_k) - 2  # minus mode (4b) + len (8b) + term (4b)
        if byte_len <= capacity_bytes:
            return v
    raise ValueError(f"Payload too long for QR Version 1-8 ({byte_len} bytes).")


def _encode_data_codewords(payload: bytes, version: int) -> list[int]:
    _, _, g1_n, g1_k, g2_n, g2_k = _VERSION_SPEC_M[version]
    total_data_cw = g1_n * g1_k + g2_n * g2_k
    total_bits = total_data_cw * 8

    bits: list[int] = []

    def push_bits(val: int, width: int) -> None:
        for shift in range(width - 1, -1, -1):
            bits.append((val >> shift) & 1)

    push_bits(0b0100, 4)  # Byte mode
    push_bits(len(payload), 8)  # Char count (8 bits for V1-9)
    for b in payload:
        push_bits(b, 8)

    # Terminator up to 4 zero bits
    term = min(4, total_bits - len(bits))
    bits.extend([0] * term)
    while len(bits) % 8 != 0:
        bits.append(0)

    cw: list[int] = []
    for i in range(0, len(bits), 8):
        byte = 0
        for b in bits[i : i + 8]:
            byte = (byte << 1) | b
        cw.append(byte)

    pad_bytes = (0xEC, 0x11)
    idx = 0
    while len(cw) < total_data_cw:
        cw.append(pad_bytes[idx % 2])
        idx += 1
    return cw


def _interleave_codewords(data_cw: list[int], version: int) -> list[int]:
    _, ecc_len, g1_n, g1_k, g2_n, g2_k = _VERSION_SPEC_M[version]
    blocks: list[list[int]] = []
    ecc_blocks: list[list[int]] = []
    pos = 0
    for count, k in ((g1_n, g1_k), (g2_n, g2_k)):
        for _ in range(count):
            blk = data_cw[pos : pos + k]
            pos += k
            blocks.append(blk)
            ecc_blocks.append(_rs_remainder(blk, ecc_len))

    out: list[int] = []
    max_k = max(len(b) for b in blocks)
    for col in range(max_k):
        for blk in blocks:
            if col < len(blk):
                out.append(blk[col])
    for col in range(ecc_len):
        for eblk in ecc_blocks:
            out.append(eblk[col])
    return out


def _place_finder(grid: list[list[int | None]], reserved: list[list[bool]], r0: int, c0: int) -> None:
    size = len(grid)
    for dr in range(-1, 8):
        for dc in range(-1, 8):
            r, c = r0 + dr, c0 + dc
            if 0 <= r < size and 0 <= c < size:
                if 0 <= dr <= 6 and 0 <= dc <= 6:
                    dark = dr in (0, 6) or dc in (0, 6) or (2 <= dr <= 4 and 2 <= dc <= 4)
                    grid[r][c] = 1 if dark else 0
                else:
                    grid[r][c] = 0
                reserved[r][c] = True


def _place_alignment(grid: list[list[int | None]], reserved: list[list[bool]], r0: int, c0: int) -> None:
    for dr in range(-2, 3):
        for dc in range(-2, 3):
            dark = max(abs(dr), abs(dc)) in (0, 2)
            grid[r0 + dr][c0 + dc] = 1 if dark else 0
            reserved[r0 + dr][c0 + dc] = True


def _build_base_matrix(version: int) -> tuple[list[list[int | None]], list[list[bool]]]:
    size = 17 + 4 * version
    grid: list[list[int | None]] = [[None] * size for _ in range(size)]
    reserved: list[list[bool]] = [[False] * size for _ in range(size)]

    _place_finder(grid, reserved, 0, 0)
    _place_finder(grid, reserved, 0, size - 7)
    _place_finder(grid, reserved, size - 7, 0)

    # Alignment patterns
    coords = _ALIGNMENT_POSITIONS[version]
    for r in coords:
        for c in coords:
            if (r == 6 and c == 6) or (r == 6 and c == size - 7) or (r == size - 7 and c == 6):
                continue
            _place_alignment(grid, reserved, r, c)

    # Timing patterns
    for i in range(8, size - 8):
        bit = 1 if i % 2 == 0 else 0
        if not reserved[6][i]:
            grid[6][i] = bit
            reserved[6][i] = True
        if not reserved[i][6]:
            grid[i][6] = bit
            reserved[i][6] = True

    # Dark module
    grid[size - 8][8] = 1
    reserved[size - 8][8] = True

    # Reserve format info areas (15 bits around finders)
    for i in range(9):
        if not reserved[8][i]:
            reserved[8][i] = True
        if not reserved[i][8]:
            reserved[i][8] = True
    for i in range(8):
        reserved[8][size - 1 - i] = True
        reserved[size - 1 - i][8] = True

    # Reserve version info for V >= 7
    if version >= 7:
        for i in range(6):
            for j in range(3):
                reserved[size - 11 + j][i] = True
                reserved[i][size - 11 + j] = True

    return grid, reserved


def _format_bits(mask_id: int) -> int:
    # ECC Level M = 00
    data = (0b00 << 3) | mask_id
    rem = data << 10
    gen = 0b10100110111
    for shift in range(4, -1, -1):
        if rem & (1 << (shift + 10)):
            rem ^= gen << shift
    raw = ((data << 10) | rem) ^ 0b101010000010010
    return raw


def _version_bits(version: int) -> int:
    rem = version << 12
    gen = 0b1111100100101
    for shift in range(5, -1, -1):
        if rem & (1 << (shift + 12)):
            rem ^= gen << shift
    return (version << 12) | rem


def _apply_format_and_version(grid: list[list[int]], version: int, mask_id: int) -> None:
    size = len(grid)
    fmt = _format_bits(mask_id)
    bits = [(fmt >> i) & 1 for i in range(15)]

    # Around top-left
    coords1 = [(8, 0), (8, 1), (8, 2), (8, 3), (8, 4), (8, 5), (8, 7), (8, 8), (7, 8), (5, 8), (4, 8), (3, 8), (2, 8), (1, 8), (0, 8)]
    for idx, (r, c) in enumerate(coords1):
        grid[r][c] = bits[14 - idx]

    # Top-right & bottom-left
    for idx in range(8):
        grid[8][size - 1 - idx] = bits[idx]
    for idx in range(7):
        grid[size - 7 + idx][8] = bits[8 + idx]

    if version >= 7:
        vbits = _version_bits(version)
        for i in range(18):
            bit = (vbits >> i) & 1
            r = i // 3
            c = size - 11 + (i % 3)
            grid[r][c] = bit
            grid[c][r] = bit


def _mask_fn(mask_id: int, r: int, c: int) -> bool:
    if mask_id == 0:
        return (r + c) % 2 == 0
    if mask_id == 1:
        return r % 2 == 0
    if mask_id == 2:
        return c % 3 == 0
    if mask_id == 3:
        return (r + c) % 3 == 0
    if mask_id == 4:
        return ((r // 2) + (c // 3)) % 2 == 0
    if mask_id == 5:
        return ((r * c) % 2 + (r * c) % 3) == 0
    if mask_id == 6:
        return (((r * c) % 2 + (r * c) % 3) % 2) == 0
    return (((r + c) % 2 + (r * c) % 3) % 2) == 0


def _penalty(grid: list[list[int]]) -> int:
    size = len(grid)
    score = 0

    # 1. Runs in rows and cols
    for line_idx in range(size):
        for is_col in (False, True):
            run_val = -1
            run_len = 0
            for j in range(size):
                val = grid[j][line_idx] if is_col else grid[line_idx][j]
                if val == run_val:
                    run_len += 1
                else:
                    if run_len >= 5:
                        score += 3 + (run_len - 5)
                    run_val = val
                    run_len = 1
            if run_len >= 5:
                score += 3 + (run_len - 5)

    # 2. 2x2 blocks
    for r in range(size - 1):
        for c in range(size - 1):
            v = grid[r][c]
            if v == grid[r][c + 1] == grid[r + 1][c] == grid[r + 1][c + 1]:
                score += 3

    # 3. Finder-like patterns
    p1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0]
    p2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1]
    for r in range(size):
        row = grid[r]
        col = [grid[k][r] for k in range(size)]
        for seq in (row, col):
            for i in range(size - 10):
                sl = seq[i : i + 11]
                if sl == p1 or sl == p2:
                    score += 40

    # 4. Dark ratio
    dark = sum(sum(row) for row in grid)
    pct = (dark * 100) / (size * size)
    score += int(abs(pct - 50) // 5) * 10
    return score


def generate_qr_matrix(text: str) -> list[list[bool]]:
    """Return a 2D boolean QR matrix (True = dark module) for the given text."""
    payload = text.encode("utf-8")
    version = _choose_version(len(payload))
    data_cw = _encode_data_codewords(payload, version)
    stream_cw = _interleave_codewords(data_cw, version)

    bits: list[int] = []
    for byte in stream_cw:
        for shift in range(7, -1, -1):
            bits.append((byte >> shift) & 1)

    base, reserved = _build_base_matrix(version)
    size = len(base)

    bit_idx = 0
    col = size - 1
    upward = True
    while col > 0:
        if col == 6:
            col -= 1
        rows = range(size - 1, -1, -1) if upward else range(size)
        for r in rows:
            for c in (col, col - 1):
                if not reserved[r][c]:
                    base[r][c] = bits[bit_idx] if bit_idx < len(bits) else 0
                    bit_idx += 1
        col -= 2
        upward = not upward

    best_grid: list[list[int]] | None = None
    best_score = 10**9
    for mask_id in range(8):
        cand = [
            [
                ((base[r][c] or 0) ^ (1 if not reserved[r][c] and _mask_fn(mask_id, r, c) else 0))
                for c in range(size)
            ]
            for r in range(size)
        ]
        _apply_format_and_version(cand, version, mask_id)
        sc = _penalty(cand)
        if sc < best_score:
            best_score = sc
            best_grid = cand

    assert best_grid is not None
    return [[bool(cell) for cell in row] for row in best_grid]


def qr_svg(text: str, box_size: int = 5, border: int = 2, fg: str = "#1c1530", bg: str = "#fffdf9") -> str:
    """Render a crisp SVG QR code for the given text."""
    matrix = generate_qr_matrix(text)
    n = len(matrix)
    dim = (n + 2 * border) * box_size
    rects: list[str] = []
    for r, row in enumerate(matrix):
        for c, dark in enumerate(row):
            if dark:
                x = (c + border) * box_size
                y = (r + border) * box_size
                rects.append(f'<rect x="{x}" y="{y}" width="{box_size}" height="{box_size}"/>')
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {dim} {dim}" '
        f'width="{dim}" height="{dim}" role="img" aria-label="QR code for shareable dossier">'
        f'<rect width="{dim}" height="{dim}" fill="{bg}"/>'
        f'<g fill="{fg}">{"".join(rects)}</g>'
        f"</svg>"
    )
