pub mod research;
#[repr(C)]
#[derive(Clone, Copy, Debug, Default)]
pub struct Frame {
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
    pub angle: f64,
    pub locked: f64,
    pub fixed: f64,
    pub ratio: f64,
    pub weight: f64,
    pub min: f64,
    pub max: f64,
}
const EPS: f64 = 1e-6;
impl Frame {
    fn bounds(self) -> (f64, f64) {
        let (s, c) = self.angle.to_radians().sin_cos();
        (
            self.w * c.abs() + self.h * s.abs(),
            self.h * c.abs() + self.w * s.abs(),
        )
    }
    fn radius(self, axis: f64) -> f64 {
        let (s, c) = (self.angle - axis).to_radians().sin_cos();
        (self.w * c.abs() + self.h * s.abs()) / 2.
    }
    pub fn intersects(self, b: Frame, g: f64) -> bool {
        [self.angle, self.angle + 90., b.angle, b.angle + 90.]
            .iter()
            .all(|&a| {
                let (s, c) = a.to_radians().sin_cos();
                ((self.x - b.x) * c + (self.y - b.y) * s).abs() + EPS
                    < self.radius(a) + b.radius(a) + g
            })
    }
}
pub fn valid(fs: &[Frame], w: f64, h: f64, m: f64, g: f64) -> bool {
    fs.iter().enumerate().all(|(i, &a)| {
        let (dx, dy) = a.bounds();
        a.w > 0.
            && a.h > 0.
            && a.x + EPS >= m + dx / 2.
            && a.y + EPS >= m + dy / 2.
            && a.x + dx / 2. <= w - m + EPS
            && a.y + dy / 2. <= h - m + EPS
            && !fs[..i].iter().any(|&b| a.intersects(b, g))
    })
}
#[derive(Clone, Copy)]
struct Space {
    l: f64,
    t: f64,
    r: f64,
    b: f64,
}
fn subtract(spaces: &mut Vec<Space>, cut: Space) {
    let mut next = Vec::new();
    for &s in spaces.iter() {
        if s.r <= cut.l + EPS || s.b <= cut.t + EPS || s.l >= cut.r - EPS || s.t >= cut.b - EPS {
            next.push(s);
            continue;
        }
        if s.l < cut.l {
            next.push(Space { r: cut.l, ..s })
        }
        if s.t < cut.t {
            next.push(Space { b: cut.t, ..s })
        }
        if s.r > cut.r {
            next.push(Space { l: cut.r, ..s })
        }
        if s.b > cut.b {
            next.push(Space { t: cut.b, ..s })
        }
    }
    spaces.clear();
    for (i, &a) in next.iter().enumerate() {
        if !next.iter().enumerate().any(|(j, b)| {
            i != j
                && a.l >= b.l
                && a.t >= b.t
                && a.r <= b.r
                && a.b <= b.b
                && (j < i || a.l > b.l || a.t > b.t || a.r < b.r || a.b < b.b)
        }) {
            spaces.push(a)
        }
    }
}
pub fn solve(frames: &mut [Frame], w: f64, h: f64, m: f64, g: f64, mode: u32) -> bool {
    fit(frames, w, h, m, g, mode, 0.)
}

// A rectangle's two projected spans are concave over the first quadrant.
// Their maximum relative to the gap is minimized at an endpoint or where
// the two normalized spans coincide. Negative limits encode discrete modes.
fn orientation(f: Frame, width: f64, height: f64, limit: f64) -> Option<(f64, f64, f64)> {
    let at = |angle| {
        let (x, y) = Frame { angle, ..f }.bounds();
        (x <= width + EPS && y <= height + EPS).then_some((angle, x, y))
    };
    if limit == 0. {
        return at(f.angle);
    }
    if let Some(hit) = at(0.) {
        return Some(hit);
    }
    let end = limit.abs().min(90.);
    if let Some(hit) = at(end) {
        return Some(hit);
    }
    if limit < 0. {
        return None;
    }
    let slope = (width * f.h - height * f.w) / (height * f.h - width * f.w);
    if slope > 0. {
        let a = slope.atan().to_degrees();
        if a < end {
            return at(a);
        }
    }
    None
}
fn fit(frames: &mut [Frame], w: f64, h: f64, m: f64, g: f64, mode: u32, limit: f64) -> bool {
    let mut order: Vec<_> = (0..frames.len()).collect();
    order.sort_by(|&i, &j| {
        let key = |f: Frame| {
            if f.locked > 0. {
                1e30
            } else if f.fixed > 0. {
                1e15 + f.w * f.h
            } else if mode.is_multiple_of(3) {
                f.weight * f.ratio.max(1. / f.ratio)
            } else {
                0.
            }
        };
        key(frames[j]).total_cmp(&key(frames[i]))
    });
    let mut work = frames.to_vec();
    let (mut low, mut high) = (0., w.max(h) * 4.);
    for _ in 0..21 {
        let scale = (low + high) / 2.;
        let mut spaces = vec![Space {
            l: m,
            t: m,
            r: w - m,
            b: h - m,
        }];
        let mut ok = true;
        for &i in &order {
            let f = &mut work[i];
            if f.locked == 0. && f.fixed == 0. {
                f.w = (scale * (f.weight * f.ratio).sqrt()).max(f.min).min(f.max);
                f.h = f.w / f.ratio;
            }
            if f.locked == 0. {
                let cost = |s: &Space, dx: f64, dy: f64| match mode % 3 {
                    0 => s.t * (w + 1.) + s.l,
                    1 => s.l * (h + 1.) + s.t,
                    _ => (s.r - s.l - dx).min(s.b - s.t - dy),
                };
                let Some((s, angle, dx, dy)) = spaces
                    .iter()
                    .filter_map(|s| {
                        orientation(*f, s.r - s.l, s.b - s.t, limit).map(|(a, x, y)| (s, a, x, y))
                    })
                    .min_by(|a, b| cost(a.0, a.2, a.3).total_cmp(&cost(b.0, b.2, b.3)))
                else {
                    ok = false;
                    break;
                };
                f.angle = angle;
                f.x = s.l + dx / 2.;
                f.y = s.t + dy / 2.;
            }
            let (dx, dy) = f.bounds();
            subtract(
                &mut spaces,
                Space {
                    l: f.x - dx / 2. - g,
                    t: f.y - dy / 2. - g,
                    r: f.x + dx / 2. + g,
                    b: f.y + dy / 2. + g,
                },
            );
        }
        if ok {
            low = scale;
            frames.copy_from_slice(&work)
        } else {
            high = scale
        }
    }
    low > 0. && valid(frames, w, h, m, g)
}
// The worker owns one private instance. JS writes 11 consecutive doubles per frame.
#[cfg(target_arch = "wasm32")]
mod wasm {
    use super::*;
    static mut DATA: [f64; 3300] = [0.; 3300];
    #[no_mangle]
    pub extern "C" fn buffer() -> *mut f64 {
        std::ptr::addr_of_mut!(DATA).cast()
    }
    #[no_mangle]
    pub extern "C" fn pack(
        n: usize,
        w: f64,
        h: f64,
        m: f64,
        g: f64,
        mode: u32,
        limit: f64,
    ) -> bool {
        if n == 0 || n > 300 {
            return false;
        }
        let fs = unsafe { std::slice::from_raw_parts_mut(buffer().cast::<Frame>(), n) };
        fit(fs, w, h, m, g, mode, limit)
    }
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn narrow_angle_window() {
        for angle in [27.3, 36.7, 45., 53.8, 61.5] {
            let f = Frame {
                w: 1260.,
                h: 270.,
                fixed: 1.,
                ..Default::default()
            };
            let (w, h) = Frame { angle, ..f }.bounds();
            let mut fs = [f];
            assert!(!fit(&mut fs, w, h, 0., 0., 0, angle - 1.));
            assert!(fit(&mut fs, w, h, 0., 0., 0, 90.));
            assert!((fs[0].angle - angle).abs() < EPS);
            assert!(valid(&fs, w, h, 0., 0.));
        }
    }
    #[test]
    fn story() {
        let mut fs = [Frame {
            ratio: 1.,
            weight: 1.,
            max: 5000.,
            ..Default::default()
        }; 74];
        assert!(solve(&mut fs, 1080., 1920., 0., 0., 0));
        assert!(fs[0].w > 149.);
        for f in &mut fs[..3] {
            f.w = 300.;
            f.h = 300.;
            f.fixed = 1.;
        }
        assert!(solve(&mut fs, 1080., 1920., 8., 4., 0));
        assert_eq!(fs[2].h, 300.);
        fs[0].locked = 1.;
        let x = fs[0].x;
        assert!(solve(&mut fs, 1080., 1920., 8., 4., 1));
        assert_eq!(fs[0].x, x);
        assert!(!solve(&mut fs, 200., 200., 0., 0., 0));
    }
    #[test]
    fn rotated() {
        let a = Frame {
            w: 2.,
            h: 2.,
            angle: 45.,
            ..Default::default()
        };
        assert!(!a.intersects(Frame { x: 2., y: 2., ..a }, 0.));
        assert!(a.intersects(Frame { x: 1., y: 1., ..a }, 0.));
    }
}
