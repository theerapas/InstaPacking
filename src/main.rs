use packing::*;
fn main() {
    let n = std::env::args()
        .nth(1)
        .map(|v| v.parse::<usize>().unwrap())
        .unwrap_or(74);
    assert!((1..=300).contains(&n));
    for mode in 0..3 {
        let mut fs = vec![
            Frame {
                ratio: 1.,
                weight: 1.,
                max: 8192.,
                ..Default::default()
            };
            n
        ];
        let start = std::time::Instant::now();
        let ok = solve(&mut fs, 1080., 1920., 8., 4., mode);
        println!(
            "strategy {mode}, valid {ok}, side {:.2}, {:?}",
            fs[0].w,
            start.elapsed()
        );
    }
}
