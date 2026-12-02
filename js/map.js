// El tablero real del juego (50×30, recortado al interior jugable), leído de img/tablero.png.
// # muro · . pasillo · H Main Hall · g sala gris · r m y t p b salas de nivel 1 a 6 (color del reverso de su carta)
export const MAP = [
  "#ppp#..........................................#",
  "#ppp#.##ppp#####.#tttttt#######tt####ggg#yyyyy.#",
  "#.....##ppp#gggttttttttt.......ttyyy.ggg.yyyyy.#",
  "#.###pp.....gggttt####.##ggg###ttyyy#ggg....yy.#",
  "#.###ppppp.#ggg..........ggg....#.###.#.yyy.yy.#",
  "#.pp#ppppp.##############gggttt.#yyyy.#.yyy.yy.#",
  "#.pp###.##.ggg.....##ttttt.#ttt.#yyyy.#.##..yy.#",
  "#.pp###..##ggg#ppptttttttt.rr##.#yyyy.#mmm.#...#",
  "#..##ppp...ggg.pppttttt....rr##.......#mmm.#.mm#",
  "##.##ppp.########tt.######.rrrrr.mmm.mmm...#.mm#",
  "#............bbb#tt.###rrr.##rrr#mmm.mmm.mm#.mm#",
  "#.bb###.##gggbbb#tt.###rrr.#.........ggg.mmggg##",
  "#.bb#bb.##gggbbb###.....HHHHHrrr#####ggg#mmggg##",
  "#.bb#bb.##gggbbb##rrr.rrHHHHHrrr#rr..gggmmmggg##",
  "#.###bbbb#........rrr.rrHHHHH....rr####.mmm#.mm#",
  "#bb#bb#bb#.######...#.rr#####.tt#rr..........mm#",
  "#bb#bb#bb#.bbbbbb##......##tt.tt##..###.mmm.#mm#",
  "#bb#bbggg..bbbbbb.##.rrrrrrtt.tt#..##mm.mmm..###",
  "######gggbbbbbbbbb##.rrrrrrtt.#.#.yy#mm.#yy#.yy#",
  "#ppp.#gggbbbbbbbbb##....ttttt.#.#.yy#mm.#yy#.yy#",
  "#ppp.##.........#pppttt.ttttt.ggg.yy.....yy..yy#",
  "#ppp....########.pppttt.##.tt.gggyyyyyy#ggg.####",
  "#ppp###..........ggg........#.gggyyyyyy#ggg#yyy#",
  "#ppp..ppp.##.####ggg#.##ttt....#........ggg.yyy#",
  "#ppp##ppp..#.ppp#gggttt#tttttt.#####yyy.yyy.yyy#",
  "##ppp##ppp.##pppppp#ttt...#ttt...tttyyy.yyy.yyy#",
  "##ppp..ppp......ppp##############ttt############"
];

// Las 80 salas de nivel, leídas de los bordes negros del tablero: [nivel, columna, fila, ancho, alto]
export const ROOMS = [[5, 1, 0, 3, 2], [5, 8, 1, 3, 2], [4, 18, 1, 3, 2], [4, 21, 1, 3, 2], [4, 31, 1, 2, 3], [3, 41, 1, 3, 2], [3, 44, 1, 2, 3], [4, 15, 2, 3, 2], [3, 33, 2, 3, 2], [5, 5, 3, 2, 3], [5, 7, 4, 3, 2], [3, 40, 4, 3, 2], [3, 44, 4, 2, 3], [5, 2, 5, 2, 3], [4, 28, 5, 3, 2], [3, 33, 5, 2, 3], [3, 35, 5, 2, 3], [4, 21, 6, 2, 3], [4, 23, 6, 3, 2], [5, 15, 7, 3, 2], [4, 18, 7, 3, 2], [1, 27, 7, 2, 3], [2, 39, 7, 3, 2], [5, 5, 8, 3, 2], [2, 45, 8, 2, 3], [4, 17, 9, 2, 3], [1, 29, 9, 3, 2], [2, 33, 9, 3, 2], [2, 37, 9, 3, 2], [6, 13, 10, 3, 2], [6, 13, 12, 3, 2], [1, 23, 10, 3, 2], [2, 41, 10, 2, 3], [6, 2, 11, 2, 3], [6, 5, 12, 2, 3], [1, 29, 12, 3, 2], [1, 18, 13, 3, 2], [1, 22, 13, 2, 3], [1, 33, 13, 2, 3], [2, 40, 13, 3, 2], [6, 7, 14, 2, 3], [2, 45, 14, 2, 3], [6, 1, 15, 2, 3], [6, 4, 15, 2, 3], [4, 30, 15, 2, 3], [6, 11, 16, 3, 2], [6, 14, 16, 3, 2], [4, 27, 16, 2, 3], [2, 40, 16, 3, 2], [1, 21, 17, 3, 2], [1, 24, 17, 3, 2], [2, 37, 17, 2, 3], [6, 9, 18, 3, 2], [6, 12, 18, 3, 2], [6, 15, 18, 3, 2], [3, 34, 18, 2, 3], [3, 41, 18, 2, 3], [3, 45, 18, 2, 3], [5, 1, 19, 3, 2], [4, 24, 19, 3, 2], [4, 27, 19, 2, 3], [5, 17, 20, 3, 2], [4, 20, 20, 3, 2], [5, 1, 21, 3, 2], [3, 33, 21, 3, 2], [3, 36, 21, 3, 2], [3, 44, 22, 3, 2], [5, 1, 23, 3, 2], [5, 6, 23, 3, 2], [4, 24, 23, 3, 2], [5, 13, 24, 3, 2], [4, 20, 24, 3, 2], [4, 27, 24, 3, 2], [3, 36, 24, 3, 2], [3, 40, 24, 3, 2], [3, 44, 24, 3, 2], [5, 2, 25, 3, 2], [5, 7, 25, 3, 2], [5, 16, 25, 3, 2], [4, 33, 25, 3, 2]];
