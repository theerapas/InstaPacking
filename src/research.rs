//! Unit squares in a centered square. State triples are x, y, radians,
//! followed by the container side. The search objective is not a certificate.
use std::f64::consts::{FRAC_PI_2, FRAC_PI_4};
fn dot(a: &[f64], b: &[f64]) -> f64 {
    a.iter().zip(b).map(|(x, y)| x * y).sum()
}
fn sign(a: f64) -> f64 {
    if a.abs() < 1e-12 {
        0.
    } else {
        a.signum()
    }
}
fn energy(x: &[f64], pressure: f64) -> (f64, Vec<f64>) {
    let end = x.len() - 1;
    let mut e = pressure * x[end];
    let mut g = vec![0.; x.len()];
    g[end] = pressure;
    let axes: Vec<_> = x.chunks_exact(3).map(|q| q[2].sin_cos()).collect();
    for (i, &(s, c)) in axes.iter().enumerate() {
        let a = 3 * i;
        for k in [a, a + 1] {
            let d = x[k].abs() + 0.5 * (s.abs() + c.abs() - x[end]);
            if d > 0. {
                e += d * d;
                g[k] += 2. * d * sign(x[k]);
                g[a + 2] += d * (sign(s) * c - sign(c) * s);
                g[end] -= d
            }
        }
        for (j, &(t, u)) in axes[..i].iter().enumerate() {
            let b = 3 * j;
            let dx = x[a] - x[b];
            let dy = x[a + 1] - x[b + 1];
            if dx * dx + dy * dy > 2. {
                continue;
            }
            let sin = s * u - c * t;
            let cos = c * u + s * t;
            let mut best = 0.;
            let mut axis = (0., 0., 0);
            for (vx, vy, index) in [(c, s, a), (-s, c, a), (u, t, b), (-t, u, b)] {
                let v = dx * vx + dy * vy;
                if v.abs() > best {
                    best = v.abs();
                    axis = (vx * v.signum(), vy * v.signum(), index)
                }
            }
            let d = 0.5 * (1. + sin.abs() + cos.abs()) - best;
            if d <= 0. {
                continue;
            }
            let (vx, vy, index) = axis;
            e += d * d;
            g[a] -= 2. * d * vx;
            g[b] += 2. * d * vx;
            g[a + 1] -= 2. * d * vy;
            g[b + 1] += 2. * d * vy;
            let da = d * (sign(sin) * cos - sign(cos) * sin);
            g[a + 2] += da;
            g[b + 2] -= da;
            g[index + 2] += 2. * d * (dx * vy - dy * vx);
        }
    }
    (e, g)
}
fn add(a: &mut [f64], b: &[f64], k: f64) {
    for (x, y) in a.iter_mut().zip(b) {
        *x += k * y
    }
}
// Limited-memory BFGS with Armijo backtracking and a curvature safeguard
// at nonsmooth changes of the closest separating axis.
fn minimize(x: &mut Vec<f64>, pressure: f64, steps: usize) {
    let (mut e, mut g) = energy(x, pressure);
    let mut history: Vec<(Vec<f64>, Vec<f64>, f64)> = vec![];
    for _ in 0..steps {
        let mut q = g.clone();
        let mut alpha = vec![];
        for (s, y, r) in history.iter().rev() {
            let a = dot(s, &q) * r;
            alpha.push(a);
            add(&mut q, y, -a)
        }
        let scale = history
            .last()
            .map_or(0.12, |(_, y, r)| 1. / (r * dot(y, y)));
        for a in &mut q {
            *a *= scale
        }
        for ((s, y, r), a) in history.iter().zip(alpha.into_iter().rev()) {
            let b = dot(y, &q) * r;
            add(&mut q, s, a - b)
        }
        let slope = dot(&q, &g);
        if slope < 1e-22 {
            break;
        }
        let mut step = 1.;
        loop {
            let mut z = x.clone();
            add(&mut z, &q, -step);
            let (v, h) = energy(&z, pressure);
            if v <= e - 0.0001 * step * slope {
                let mut y = h.clone();
                add(&mut y, &g, -1.);
                for a in &mut q {
                    *a *= -step
                }
                let sy = dot(&q, &y);
                if sy > 1e-20 {
                    if history.len() == 7 {
                        history.remove(0);
                    }
                    history.push((q, y, 1. / sy))
                }
                *x = z;
                e = v;
                g = h;
                break;
            }
            step *= 0.5;
            if step < 1e-10 {
                return;
            }
        }
    }
}
// Expand centers just enough to separate all pairs, then recenter bounds.
fn repair(x: &mut [f64]) {
    let n = x.len() / 3;
    let mut scale = 1f64;
    for i in 0..n {
        for j in 0..i {
            let dx = x[3 * i] - x[3 * j];
            let dy = x[3 * i + 1] - x[3 * j + 1];
            let a = x[3 * i + 2];
            let b = x[3 * j + 2];
            let (s, c) = (a - b).sin_cos();
            let span = 0.5 * (1. + s.abs() + c.abs());
            let mut sep = 0f64;
            for angle in [a, b] {
                let (u, v) = angle.sin_cos();
                sep = sep
                    .max((dx * u - dy * v).abs())
                    .max((dx * v + dy * u).abs())
            }
            scale = scale.max(span / sep);
        }
    }
    let mut side = 0f64;
    for k in 0..2 {
        let (mut l, mut h) = (f64::INFINITY, f64::NEG_INFINITY);
        for q in x.chunks_exact_mut(3) {
            q[k] *= scale + 1e-12;
            let (s, c) = q[2].sin_cos();
            let r = 0.5 * (s.abs() + c.abs());
            l = l.min(q[k] - r);
            h = h.max(q[k] + r)
        }
        for q in x.chunks_exact_mut(3) {
            q[k] -= (h + l) / 2.
        }
        side = side.max(h - l)
    }
    x[3 * n] = side + 1e-11
}
pub fn grid(n: usize) -> Vec<f64> {
    let m = (n as f64).sqrt().ceil() as usize;
    let d = (m - 1) as f64 / 2.;
    let mut x = vec![];
    for i in 0..n {
        x.extend([(i % m) as f64 - d, (i / m) as f64 - d, 0.])
    }
    x.push(m as f64);
    x
}
pub fn search(n: usize, seed: u32) -> Vec<f64> {
    from_pattern(n, seed, &[])
}
pub fn from_pattern(n: usize, seed: u32, poses: &[f64]) -> Vec<f64> {
    let mut state = seed;
    let mut rand = || {
        state = state.wrapping_mul(1664525).wrapping_add(1013904223);
        state as f64 / 4294967296.
    };
    let mut x = grid(n);
    let mut best = x.clone();
    let l = (n as f64).sqrt();
    let side = x[3 * n];
    let mut pool = grid((side * side) as usize);
    for i in 0..n {
        let j = i + ((side * side - i as f64) * rand()) as usize;
        for k in 0..2 {
            pool.swap(3 * i + k, 3 * j + k);
            x[3 * i + k] = match seed % 3 {
                0 => (rand() - 0.5) * l,
                _ => pool[3 * i + k] + 0.3 * (rand() - 0.5),
            }
        }
        x[3 * i + 2] = if seed % 3 == 1 {
            if rand() < 0.3 {
                FRAC_PI_4
            } else {
                0.
            }
        } else {
            (rand() - 0.5) * FRAC_PI_2
        };
    }
    if poses.len() == 3 * n && poses.iter().all(|v| v.is_finite()) {
        x[..3 * n].copy_from_slice(poses);
        repair(&mut x);
        if x[3 * n] < best[3 * n] {
            best.clone_from(&x)
        }
    }
    let mut basin = x.clone();
    for hop in 0..4 {
        if hop > 0 {
            x.clone_from(&basin);
            let j = (rand() * n as f64) as usize;
            let (cx, cy) = (x[3 * j], x[3 * j + 1]);
            let angle = (rand() - 0.5) * 1.6;
            let (s, c) = angle.sin_cos();
            for q in x.chunks_exact_mut(3) {
                let (dx, dy) = (q[0] - cx, q[1] - cy);
                if dx * dx + dy * dy < 2.4 {
                    q[0] = cx + c * dx - s * dy;
                    q[1] = cy + s * dx + c * dy;
                    q[2] += angle
                }
            }
        }
        x[3 * n] = l;
        for (p, count) in [(0.35, 90), (0.04, 100), (0.001, 130), (0.000001, 130)] {
            minimize(&mut x, p, count)
        }
        repair(&mut x);
        if !x.iter().all(|v| v.is_finite()) {
            continue;
        }
        if x[3 * n] < best[3 * n] {
            best.clone_from(&x)
        }
        if hop == 0 || rand() < ((basin[3 * n] - x[3 * n]) / (0.09 / (hop + 1) as f64)).exp() {
            basin.clone_from(&x)
        }
    }
    best
}
#[cfg(target_arch = "wasm32")]
#[no_mangle]
pub extern "C" fn patterned(n: usize, seed: u32) -> f64 {
    if !(1..=300).contains(&n) {
        return 0.;
    }
    let x = from_pattern(n, seed, unsafe {
        std::slice::from_raw_parts(super::wasm::buffer(), 3 * n)
    });
    unsafe { std::ptr::copy_nonoverlapping(x.as_ptr(), super::wasm::buffer(), x.len()) }
    x[3 * n]
}
#[cfg(target_arch = "wasm32")]
#[no_mangle]
pub extern "C" fn research(n: usize, seed: u32) -> f64 {
    if !(1..=300).contains(&n) {
        return 0.;
    }
    let x = search(n, seed);
    unsafe { std::ptr::copy_nonoverlapping(x.as_ptr(), super::wasm::buffer(), x.len()) }
    x[3 * n]
}
#[test]
fn beats_grid() {
    let x = search(17, 13);
    assert!(x[51] < 4.9);
    assert_eq!(search(17, 13), x);
    let fs: Vec<_> = x
        .chunks_exact(3)
        .map(|q| super::Frame {
            x: q[0] + x[51] / 2.,
            y: q[1] + x[51] / 2.,
            w: 1.,
            h: 1.,
            angle: q[2].to_degrees(),
            ..Default::default()
        })
        .collect();
    assert!(super::valid(&fs, x[51], x[51], 0., 0.));
}
#[test]
fn gradient() {
    let x = vec![0.81, 0.2, 0.33, 0., 0., -0.1, 2.2];
    let (_, g) = energy(&x, 0.1);
    for i in 0..x.len() {
        let mut y = x.clone();
        y[i] += 1e-6;
        let a = energy(&y, 0.1).0;
        y[i] -= 2e-6;
        assert!(((a - energy(&y, 0.1).0) / 2e-6 - g[i]).abs() < 1e-6)
    }
}
