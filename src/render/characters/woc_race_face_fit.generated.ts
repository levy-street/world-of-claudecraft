// The races' own faces fitted to the human head: written by
// scripts/assets/woc_character/build_woc_race_faces.mjs from the shipped human head files and
// each race's source face. Do not edit by hand: rebuild the faces.
//
// Per race head type: `centre`, a point inside the human skull (the head bone's space) every
// human reach is measured from, and `shift`, where the race's own middle stands from it (the
// race's reach is measured from there); `ratios`, how far the race's head reaches in each
// direction over the human head's (a 24 by 48 latitude and longitude grid, rows from straight down to
// straight up, columns from straight back round through the front; little-endian 16 bit
// steps over [0.5, 2.2], base64); `crownRise`, how much higher its crown stands
// than the human head's; `skin`, the median linear colour of its paint's skin faces (what
// the skin tone is mapped from); `eye`, its eyeballs' reference (linear: the eye colour
// layer takes what is clearly more saturated than it, the iris); `piercings`, where the middle
// of each of the human head's piercings settles on the race's own parts (the head bone's
// space); `drop`, how far a face sits lower than its sculpt was seated (already in its
// shift, crown and piercings; armour that wraps the head takes it only round the head).
import type { WocRaceFaceFit } from './woc_race_face_core';

export const WOC_RACE_FACE_FITS: Readonly<Record<string, WocRaceFaceFit>> = {
  oa: {
    centre: [0.00004, 0.06458, 0.03805],
    shift: [0, -0.00335, -0.05368],
    crownRise: -0.00753,
    skin: [0.1046, 0.0953, 0.0212],
    eye: [0.1107, 0.0923, 0.072],
    piercings: {
      lobe_l: [0.0691, 0.0453, -0.0346],
      lobe_r: [-0.0669, 0.0462, -0.0375],
      rim_l: [0.0788, 0.0893, -0.0519],
      rim_r: [-0.0774, 0.0905, -0.0516],
      nostril: [0.0103, 0.0563, 0.0773],
      septum: [-0.0019, 0.0523, 0.0779],
      brow: [-0.0371, 0.0878, 0.0586],
      lip: [0.0073, 0.0082, 0.09],
    },
    ratios:
      'eHl4eXh5eHl4eXh5eHl4eXh5eHl4eXh5eHl4eXh5eHl4eXh5eHl4eXh5eHl4eXh5eHl4eXh5eHl4eXh5eHl4eXh5eHl4' +
      'eXh5eHl4eXh5eHl4eXh5eHl4eXh5eHl4eXh5UmG2YXVii2MPZRZncGmAa6hsBG2zbQZwbXRqekeBd4hjjzSVlJjkl9eS' +
      '+4vMhoyEhYS6hvmLHZNumCiZvZUAkCeJ4IHMeop0yW8bbTxs6mvragRpy2bXZF5jV2KrYVFhLE3lTVFPeFGNVLxYvl2v' +
      'YnFmuGjdahRvWHbmf2OKpZS4ncGkKKi4pY+dyZPujBaKJ4oYjSeUZZ4Lp7GpZqadn7qWW4yBgWl3TG8Sajhn0WRLYadc' +
      '5VfmU/RQ+E6+TSNNy1ZPV1pYE1q/XItgL2XuafZt4XBLc452ZHtagYeH/4wDkU+Te5O2kGmL4IUtgqWAx4CWgquGyoyp' +
      'kr6VwpW5k/OPhIojhLR9/XeWc0dw9GzIaPpjY1+8W0BZyVcIV7lW/GRDZa5lZWbXZ0pqYm1kcNFyqXRPdlR463rGfXqA' +
      'loKqg6KDpYKxgPl9NnsleSR4T3i2eWJ88n9cg6mF0YYgh2iGh4TNgZ1+V3t1eBB2lXNwcMBsRGm7ZmBl6mTaZN9kV2+/' +
      'b+pvqm+Bb+pvrXA9cYBx4nG8cv1zXXWwdvx3OHkYenF6cHolelJ553djdoJ1w3U7d4t53ntfffJ9En4FfqV93Hy7ez16' +
      'eHjRdpl1mXRNc5dx928Ib+1uMm9KbzNvlm2ebl5vAW/RbXZsQ2tRavFpmGodbKttuG6eb/lw0XKhdCN2m3cOedV5fHmM' +
      'ePh3XHjEeZ17zXyRfE977XmveGZ3K3YzdUt0AnNSccxv4m54bktuWm64biZvGm9TbnptTmDgYXVjuGOVYsFgG197XpJf' +
      'i2JRZgVp/Wl/au1rMG5dcC9yPXTBduV44XkAehB6iXpkexx80Hsjetp363VOdI9y7nANcLdvm27Va0NoeGUbZOxjcGQQ' +
      'ZRhlBGQDYlFg2E9NURZTAlTOU/xSdlJeU8JWr1wPY9ZmWWfxZspnsWlja55sVm4dcTF0gXbmd8B4NnkgeUR4dXbvc5hx' +
      'GnAJb65tWWwebONsa2ypaJNiA12TWQ1YmldTV2pWfFTzUQVQtUOjRBlGcUdxSDxJUErETBVSSFo1YvdlbmX5YxhkbGV9' +
      'ZgRnI2jDalRuo3EddKh1A3bpdI9ymG/KbONqGWq7afxoNWi2aKxqfGvtZ1NgXVjVUrVPy00iTDVK50eWRf1Djz0WPj8/' +
      '3EDIQtBEB0eVSlZRy1qbYgBlOGNGYTlhVmIkY1Fj+GM1ZsZpj228cL1y53L3cKBtIWp7ZyVm6WXrZXFl22SEZQtoTWpO' +
      'aNBgXVcaUMFLyEgORmND9UAHP9o9Vzu0O7Y8cT7VQINDU0aVSkhSGVzaYpJj8mAZX0xfemBLYWZhuGFiY3RmHWp+bapv' +
      'pW9NbbppY2YwZFJjYGN1Y/JiPGKgYiNlbGhAaMVhuldRTzdKvEZ/Q39AGj54PJQ73zotOxU8xz1NQEBDUUa4SlZSp1uU' +
      'Yalh7V5DXZZdxF6fX9FfDGBCYaljwWbAaa1rlGt0aWhmsWPuYTFhJGEPYXFgq1/yX1xi32VjZqNg6VZ5TkVJrUVYQl4/' +
      'Jj3DOw07DDtSOyM8uj0zQDJDREYpSnJQTFjAXWJeSlzdWiBbJlz4XGVd7F0sX0VhymMPZmVnR2fJZZ5jhmHqX+5edV4M' +
      'XlVdoFzrXBFf4mHBYVdc/VPmTFNI5ESuQew++DzLOzM7gDu6O3E84T0xQBZDA0YhSX1NHFO2VydZSFiEV9NXmFhCWelZ' +
      '9lqxXP5eV2EZY+1jymPUYkdhcV+rXUtcZVu3WvpZS1lUWZha9VvOWh5WBVAGS2pHRERCQcg+HT0lPKU7FTw8PNA8Cz4Z' +
      'QMBCeEUCSNZKTU6PUVhTv1PvU3BU9VRgVRJWdlegWUZcxl58YDRhHWFdYPdeEF0OW2pZVlifV/dWQVbBVbZVeVXAU1hQ' +
      'hkxLSXpGp0PvQMQ+YT2fPDk8rTy/PC09LT7kPytCmETWRvFIHks9TepODFDjUIhR6VEqUrxSC1QwVuFYeltQXS1ePF6S' +
      'XSlcMVonWI5WkVX6VG9Us1PDUrpReVCxTmhMBEq4R2JF8EKeQNA+sT0dPdE8PT1APY89Wj65P5FBm0OZRXNHKknCSjNM' +
      'bk1jTgdPYU+eTwxQBlHAUhJVblcyWSFaVVrUWZVY1VYWVcdTAVOKUhBSVVFCUOZOX029SwJKL0hIRktER0JrQPk+Ez6d' +
      'PWA9zj3KPQg+rT7GPztB3EKERCNGq0cQSUxKVUsgTK1MCk1STa1NXE6UT0hRFFN8VExVjFU/VWRUKVPuUQBRalABUItP' +
      '3E7hTaFMPUvNSVFIw0YoRYdD7UF3QFA/kD4oPvA9cz5vPqY+Mz8YQD5BhULUQyVFb0ahR6hIdkkQSoVK4kozS4tLDUzY' +
      'TOpNDU/9T5JQyVCmUDJQh0/WTkZO2E11Tf9MY0yUS5BKa0k4SP1GukV0RCtD6EHBQNI/Kj/HPpI+Qz9FP3c/6j+hQIdB' +
      'hUKHQ4hEiEV8RkxH7UdmSMlIIUlzScRJI0qdSjVL2UtoTMVM6UzcTKhMX0wRTMpLg0stS8FKOkqSScdI4UfwRv1FC0UV' +
      'RBZDF0IvQW9A4j+IP1k/T0BYQH5A0kBVQf9Bu0J3Qy5E6ESgRURGxkYsR4JHz0cTSFJIkkjbSC9JiknZSQpKGUoQSvpJ' +
      '30nDSaNJdkk1Sd9Ic0jwR1RHp0byRUBFlETjQyZDZkK3QSdBvEB4QFhAVkNcQ2lDg0OtQ+VDJERiRJ5E3UQgRWBFl0XD' +
      'RehFB0YgRjZGS0ZjRn5Gl0aqRrJGsEaqRqRGn0aYRo1GfEZjRkVGHkbvRbdFeUU4RfpEv0SEREREAUTEQ5RDcUNcQ1VD' +
      '6UTpROlE6UTpROlE6UTpROlE6UTpROlE6UTpROlE6UTpROlE6UTpROlE6UTpROlE6UTpROlE6UTpROlE6UTpROlE6UTp' +
      'ROlE6UTpROlE6UTpROlE6UTpROlE6UTpROlE',
    drop: 0.03,
  },
  ob: {
    centre: [0.01113, 0.09116, 0.02314],
    shift: [0, 0.00348, -0.00146],
    crownRise: 0.00508,
    skin: [0.0999, 0.0887, 0.0194],
    eye: [0.0698, 0.0553, 0.0449],
    piercings: {
      lobe_l: [0.0591, 0.0614, -0.0026],
      lobe_r: [-0.0581, 0.0589, -0.0019],
      rim_l: [0.09, 0.1215, -0.048],
      rim_r: [-0.0886, 0.121, -0.0487],
      nostril: [0.0108, 0.0762, 0.0966],
      septum: [-0.0016, 0.071, 0.0989],
      brow: [-0.0189, 0.124, 0.0869],
      lip: [0.0114, 0.0448, 0.0968],
    },
    ratios:
      '9VL1UvVS9VL1UvVS9VL1UvVS9VL1UvVS9VL1UvVS9VL1UvVS9VL1UvVS9VL1UvVS9VL1UvVS9VL1UvVS9VL1UvVS9VL1' +
      'UvVS9VL1UvVS9VL1UvVS9VL1UvVS9VL1UvVSqWDHYNVgz2DBYMRg4WACYQxh/2DiYIhgrF9PXpJcJ1qsVn9Sj06uS2RK' +
      'p0qBS9tLV0v+ScRH+ESVQoJB5kFxQ8ZFmEjbS65PxlNdV99ZV1s1XOdcpF10Xjxf2V8/YH5gOXfFdxx4OHg2eFh4sHjE' +
      'eOd3D3a6c/pwbm1DaSRlBGEiXHRW7VB8TKVJREhmRyZGakRIQoQ/IzwFOT43HzdHOEg65zw3QI5EDkovUPZVq1ppXtxh' +
      'v2VVavtusXIPdWl2J4d1iI6JK4ooiuSJrInliHaGPIIcfah3znHna9Jm0mJNX9Bbb1g/VTJSOE89TFpJ2UbQRPlCEkE4' +
      'P8k9/zzbPE09Sz7GP8dBkkRoSC5NhlIxWFVehGX3baJ2z32hgnSFNpGbk9qVOJcal+uVYpQskj6OdojXgRx7THS2bTBo' +
      'LmRaYR5fCF2gWn5Xj1M4TyBL0EddRXxDzkEnQJ8+gD0LPVQ9OT5tP5lAvkFhQ0VG7EpLURhZXGIcbVh4ToKtiVKOO5B5' +
      'k3aWL5jJl7qVApO3jziLkYWmf/h5SHSIbltpfWX+YlBhvl+uXalag1aVUZ9MXUgRRXpCL0D5PQY8wDp3OiY7gzwPPjw/' +
      '1D9oQBtCzUWZSydTO1y3ZhJyEX0chkeMqYgXjOiOOJBcj+KMzYlthnuCKn4peqN2/XK9bkJqembnYxliUmAxXpFbH1iW' +
      'U0NOBUmbRAdB6z0fO+c4qTeUN4I4FDrIOw09tD1rPkVAuEOJSJxOGVYSX0xp8HNdfTGEn4G+hNKGTofwhVWDaYCTfbl6' +
      '9Xeldb9znXGebtVqDGfpYzVhfV7wW/NZ/Ve8VJtPlUkcRLI/EDwSOe023zXmNcI2GjiLObM6ljsCPdk/3EMrSM1Mo1JE' +
      'Wn1jYm1hdiN9XH4cgXaCN4JsgL99DHvPeOh2G3V7cxtyonCBbnRrvmfNY7ZfrFujWIBXXVemVc9QGErbQxY/djulOLk2' +
      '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' +
      'SmFKYUphSmFKYUphSmFKYUphSmFKYUphSmFK',
  },
  ga: {
    centre: [0.00004, 0.06458, 0.03805],
    shift: [0, 0.04436, -0.01284],
    crownRise: 0.06059,
    skin: [0.3005, 0.2542, 0.0931],
    eye: [0.0264, 0.021, 0.0161],
    piercings: {
      lobe_l: [0.0811, 0.049, 0.0076],
      lobe_r: [-0.0852, 0.0479, 0.0108],
      rim_l: [0.1342, 0.133, -0.0353],
      rim_r: [-0.1396, 0.1357, -0.0352],
      nostril: [0.0022, 0.0403, 0.1711],
      septum: [0.0006, 0.0381, 0.1715],
      brow: [-0.0474, 0.1292, 0.1133],
      lip: [0.0082, 0.0348, 0.1189],
    },
    ratios:
      'ml6aXppeml6aXppeml6aXppeml6aXppeml6aXppeml6aXppeml6aXppeml6aXppeml6aXppeml6aXppeml6aXppeml6a' +
      'Xppeml6aXppeml6aXppeml6aXppeml6aXppeAlBQUX1T1VXSV0ZZLlp3WhpaeVlVWTBa6lszXhBhrmTXaPJshHCGcx52' +
      'KnhdeZp5+XiGd111zHICcNxsJGnzZKVgqVw+WV1WEVS9UqRSZ1NAVK9UoFQoVFVTLVLhUPJPNkGLQ31H3Eu2T7RS0FTz' +
      'VRZW1lWDVjBZz12rY2FqwnEkeZp/4YSFifaNxpEUlIOUO5NjkC+MUoeIgsN9S3ijcfppAGJXWllTi03KSY5IFUnvSShK' +
      'nkl6SNdGyESXQg5BTEX+RvBJb03iUA5U01bkWBRa/1oGXUphm2fMbuB1XnzDgaaFYoj2igCOCpEKk1+TDJJDj2WLWYcJ' +
      'hHmBtH66eix1RG5mZjBeyFZ9UeNOME7aTfVMkksQSppINUftRRVFGU7ATv1P3lFyVLdXSltcXoFgh2IMZvlrf3PSerqA' +
      'BIW7h+uIFYkuiemJKoskjBKMuopXiJKFZINtgmCCQYIagWN+3Xlsc41rmmMgXf9YwFb6VMJSZlCaTq5NgU2sTdhNdFv2' +
      'WlNaXFrNW91e3WKZZphp1mzIcaN45H+ohS6J1IoIi+OJpocDhdiCoIEPgWCAG3+AfW18y3ywfj2BXoNxhDOEaILMfoR5' +
      'LHOhbPdmxWJwXydcKFlPVx1XUlgDWjNbLGr5aDVnJmbWZntpWW1kcU110nmkfyWGu4szj4iQUJDCjp2L6oaCgb18mHkC' +
      'eAd35nXgdBB1cnfde++AIYXKhweJG4kqiCWGkIIOfZ927nBrbIloUWWDY7Jjn2UmaO1pmHZYdZJzmnJQc7p1V3mmfWiC' +
      'mocVjRySs5V2l66XpJb4k/qO1ocXgMt5OHYTda50kXMccilyL3UYezGCT4hUjHKOYo+9j4iP2o3biUGEtH7yedN1hHKc' +
      'cI9wNXKVdFp23X4DfvJ8y3wbfrqAZIQUiV6OSZM1lyCaEZzsnK+cKpuVlyeRaoiRfyt5sXZ+d6V4VXcudIlywnS+eqGC' +
      '8YkejxeSlZNQlICUtJN5kRCOBIqchT6BqX1ye896n3s9fZt+3oKKgk+CFYMthUaIOIxQkfyWS5smnY+dwZ26nfCczZqH' +
      'lqiPEYf2fsZ5DHkFfMN+Nn0oeFp08nSmeZSAl4cgjciQ8JIvlPuUjJW7ldGUCpKRja6IrIQKgsiAx4CggY6Cb4OOgwWE' +
      'joVWiN2L9o9BlU6bWJ9vnz2dXptHmgaZnZZRkh2MH4UMf5B73ntdf1OCsYAoe3924HXZeL99JYPsh3uL542/j8qRmJSG' +
      'l3OY0pWskF2LOodYhJ6CDIJiggmDrYElghyDL4VriCqMG5AOlfSayp7lnQuayZY4lUeUlpI2jz+K6ISOgA5++H3hf2iB' +
      '2X+gexR4hHeEecp8e4DXg0qG+IemiWKMxZBrlRWXKpTOjuqJRoZ9g4iBoYCtgC+BnH5Pf5OA64JYhiWKxI3KkXeWhpmO' +
      'mOqU5ZHIkL+QapCSjuWKZYZvgrl/V373faF9Pnz7eW54zXjZeqV9X4BPgiuDeoM/hHmGjornjlyQzo2NifWFKoOvgLl+' +
      'tH2bfQl+CnvVeyt9gX/hgqmGEoofjROQ9pGCkW2PsI04jbmNVY7JjS+L/4awgkl/1nz/eo15YHiFd2t3kHjvetF9HYAD' +
      'gaqAC4AYgFqB5IOThm2H44Vqgy+BDH/YfAp7GXoAemt6eXc4eGh5fHuXfjyCmIUviBGKL4tPi7KKAoq5iQGKmIp1inCI' +
      'm4RegO18V3o6eJF2k3VCdZR1wXb0eKF7j332fUx9pXyhfEV9Z36Ef9J/HH/dfVx8g3qJeAV3VnZjdtp2D3SodI51MXfL' +
      'eQ59SYDdgp6EroU2hlKGH4bIhZiFjoX3hPKCqH9MfLx5z3cfdrp04nOUc6tzSXS6dbZ3QXmueWN5LnlWead5+Xkvehd6' +
      'lnmueF13r3UIdPByonLscnpzwnAtccJx5XLYdHd3TXrZfNJ+LIADgXeBk4Fcge+AQ4DyfrZ8D3rkd3l2XXU7dDNzfHIV' +
      'ct1x4HFvcpdzzXSCdcR17nUQdgd2znV9dQt1YnRxczVy03CkbwpvG2+ebz5wnm3jbT1u/m5dcE9ykXTUdtR4Y3p2eyZ8' +
      'gHx5fAJ8/npMeR93InXfcy9zkXLScRVxfXARcL5vf2+Lbxdw/3DdcXVyxnLFcmty1HEpcXFwnm+sbqNtpWzta7Jr+2uV' +
      'bDFt52oYa1pr62vybGNuGHDpca1zMHVUdhV3dHdod+N21XVGdIlyI3FTcNpvY2/ZblBu1213bTBt+mztbDJtzm2Nbi9v' +
      'i2+HbyBvd26ybeRsEGw8a3RqymlaaUVpj2kUapRq7mgZaVlp3Gm2atprKG2LbvBvN3E5ct1yFnPkck9yYHExcPtuBG5h' +
      'bfBsiWwkbMJrY2sNa81qpWqgatBqNmu7aztslWyqbG1s72tLa5tq72lPab5oQWjsZ9Nn/mdWaLBoz2f7ZzporWhjaU5q' +
      'VWtjbG1tYm4ob59vt29zb+NuIG5GbXZszWtTa/tqtWp2ajBq32mLaUFpD2kEaSZpbGnCaRlqZGqKanhqLmrCaUlp1Whp' +
      'aP5nl2dIZyVnM2djZ51nYWeNZ8VnHmiiaFBpGGrjaqBrR2zNbB9tLm35bIts+mtga9dqb2oqav9p32m6aYRpOmnoaJlo' +
      'XGhCaE9od2ioaNtoDWkvaTBpDGnPaIpoR2gDaLVnYGccZ/hm+GYRZzdnD2gkaDxoWWiCaLlo/WhDaYJpt2nhaf1pB2r8' +
      'ad1psWmBaVlpPmkxaStpJWkYaQFp4Gi8aJhofGhuaGtocGh4aINoj2iZaJpokmiDaHJoYWhNaDNoFWj7Z+1n6mfwZ/1n' +
      'fmh+aH5ofmh+aH5ofmh+aH5ofmh+aH5ofmh+aH5ofmh+aH5ofmh+aH5ofmh+aH5ofmh+aH5ofmh+aH5ofmh+aH5ofmh+' +
      'aH5ofmh+aH5ofmh+aH5ofmh+aH5ofmh+aH5o',
  },
  gb: {
    centre: [0.01113, 0.09116, 0.02314],
    shift: [0, 0.02991, 0.02684],
    crownRise: 0.05611,
    skin: [0.3419, 0.3372, 0.0999],
    eye: [0.2605, 0.2039, 0.1644],
    piercings: {
      lobe_l: [0.0929, 0.0692, 0.0213],
      lobe_r: [-0.097, 0.0679, 0.0193],
      rim_l: [0.1709, 0.1603, -0.0531],
      rim_r: [-0.1683, 0.1619, -0.0516],
      nostril: [0.0147, 0.0963, 0.1674],
      septum: [0.006, 0.0839, 0.1702],
      brow: [-0.0294, 0.1571, 0.1348],
      lip: [0.0187, 0.0519, 0.1475],
    },
    ratios:
      'PWw9bD1sPWw9bD1sPWw9bD1sPWw9bD1sPWw9bD1sPWw9bD1sPWw9bD1sPWw9bD1sPWw9bD1sPWw9bD1sPWw9bD1sPWw9' +
      'bD1sPWw9bD1sPWw9bD1sPWw9bD1sPWw9bD1so3uRf86E44kFjC6KXoY1gwKBb36Ce/R5i3oefP1893vJeHp0jHDlbdhs' +
      'QW06bqBu+21GbHNp6mXXYixhwWDfYCBhm2FMYmJil2D4XJpZpFhoWtpd3WEaZtFq5G+VdF54eYiUj6GYV6ERpQOioJt+' +
      'lnaTiJAXjd2K9YpBjOOMeItwh6WB1ntLd5V0rnO4c4pznHLRcPBtHWpvZgpk1mLVYW1g5V6SXXFbvFbKT+5JLUjGSkZQ' +
      'UFdXX2VoAXLnejOCzoumkXCYwZ5toTGfoZogl4yVw5T0k0uT8pJ9knqRu48NjYGJioWlgUR+v3v/eat4iXd/dlt1+XOb' +
      'cqJx9XAJcIJuhWw+ahBnCmKpWz1W2FPVVJVYa17MZUJuF3dGfxaGvpIRl02b0Z4CoFWeZptKmcWYj5kJm12copxvmzKZ' +
      'm5blk+eQj433iWaGCoPZf+Z8gnrteBZ4xXfed1F443hEeUZ513ivdx91lXCrajllA2K1YTBkFGnUb7h37X+Fh8qNDJ4B' +
      'oQ6jEaSdo8ShfZ8BnhaeBaBko8umdKiYp9akO6FOnSeZ+5QkkcaNaopfhrOBXH1VeuR41HjbeaR7tX2tf3GB4oJ1g0uC' +
      '0X6NeS50hnCWb41xHnatfGuEeYzgk82ZDa0mr72v9K75rDyqlaciptKm4KmVrkaz+LWXtYCyqa3Ap0KhDpsylvWSQ5Bt' +
      'jOSG3oAlfK15f3k4ez9+woEbhRaImoo+jFOMZIqzhl6C8X7GfZR/R4Qri0yTrJtEoyupbb1Ivyu/VL02une2JrPVsZCz' +
      'qbdovGXAhsLjwVG+RLg1sOGm+p2el5CUPJPMkJCLgYQlfmF6sHm1e6h/YYTUiIeMYo9RkTiSB5LFkLSOnIzVi6qNgZLO' +
      'mYCiZKtUs3W5scvAzYTNT8vAx6DDNcBkvwHCMMZQyb3K58phyVfFX75xtHmoGZ2blVKTH5S8kyiPN4dff2F68ni+egF/' +
      'bYSficKNqZCPku+TJpU1lueWP5f+l2SaTZ+spp6vyLjywF3H59RB10HXU9Uw0qPO3ctry5vNNNDJ0IfPx81hy+3GJ7+2' +
      's9+l/5gkkQeQ/5JIlMSPwoYAfqx4EXeVeKN8HIKHh9uLwo6ckD2STJTzlgaaJJ0xoMyj6agAsJ24j8GryULQNdi+2iTb' +
      '/Nnx15vVvtMs07bTu9Pv0f7OOsxZyXrE47tbr5WgFJPvig6Kr41Nj0eKloAHeNdzbnOJdZ555X4ehEmIDovSjIuOHZHv' +
      'lOWZQJ86pPCoQK7htMa8G8XnzHbTodZI2S7aA9pE2SnY/NYE1ubUudI8z3TLdsioxcbA4bfyqtObvo1jhLiBloMjhO9+' +
      'zHV9bkRsF27ncdJ2TXxZgSGFeYffiF6KJY33kYmYZp8+pTeqY6+JtbS8UcSey/HRp9Fv1ODVptb/1sPW6NWE1FfS8s6m' +
      'yr3GKcQQwga+8LWIqXGanYtUgIx6LXkUeIdzPGyfZuple2n4bgN1BHsTgG6DGoXMhaaGFIkzjqqVX518o0WoKK35sp+5' +
      'lMBExyjNWso0zR7PmtCv0ffRMNFkz5PMx8ioxG/Bs7+GvsO7SLVSqgycJI2VgER4/XNiccBtvWjXZLdkemhNbrJ0xXqJ' +
      'f06CSINLg3KDEoVkiVeQ/ZdZnmqjeqhErpa08brvwDTGY8ExxGHGPMikySXKX8lOxzjEqMB1vV27Zrqvuau3mrJ8qQOd' +
      'Z480gxp6SXSTcGptJmquZ5xnd2pab/10MXr2fet/bYA+gCyAIIEZhHCJGZCNll6cHKIdqCmu5bMgubC9SLfquRq88b1A' +
      'v6S/y764vNy5AbfstNKzPbNosmCw/6t1pC2az45XhAl8DnbUcbFuPGySal5qKGytb+pzpnceeld7ynvweyZ85XzefqOC' +
      '/ochjm2Ut5rcoJSmrasosAu0g6zarsywT7IwsyyzJrJEsPit8Kuwqh6qoKmPqFemUKL/m72TxYqAgrp7dXZecjtv62xm' +
      'a+1q2GsQbtVwMXOtdIJ1G3apdjl3A3iQeXR82oBmhouMzZK/mAmei6JkprWpfKF6oxGlJqaGphOm56RFo4ehEqArn6ye' +
      'Gp76nOead5dqkg2MRIUBf8F5fXX0cQRvsGwNa0JqfGqiazdtn26NbyhwunBacQJy2nJPdNp2q3qQfxuFzoozkO6U5Zg5' +
      'nBKftZZemJ+ZXZpvms2Zq5hQl/KVvpTUkyKTZZJWkauPGo12ieqEAYBbe193D3QzcaJubGy8arlpdWnaaZ5qZ2v0a0xs' +
      'm2wHbaBthW77b1RyqnXWeYh+XIPvh/mLXI80kqWU3Iw3jjOPwY/Fj0KPZI5cjUSMLosuikqJbIhzhy6Ga4QDgvp+kns4' +
      'eEN1w3KJcGtueWziashpOWklaWFptGnuaQdqH2pjavhq8GtnbYJvTHKldVd5H327gPiDvYYXiSOLloSqhXCG4ob4hrWG' +
      'MIaChbWEz4PggvuBI4FFgEh/Dn57fH96OXjqddBz+XFDcJRu92ySa35qyGlsaU9pTWlNaUtpW2mkaUZqS2uybHxup3Ah' +
      'c8p1fngbe4R9qX+LgTKDOX4Lf55/938YgAaAyX9sf+9+VH6kffF8QnyMe8V65XnXeIt3EnaTdCtz2nGPcEBv+m3WbOVr' +
      'LWuzamdqN2obahZqOGqUajtrMGxmbc5uXHAGcsFzgXU4d9x4aHrbeyZ96HYyd2N3gHeNd493iHd2d1l3MHf8dsJ2hHZC' +
      'dvp1rXVVdep0c3T8c4lzFnOdch5ypHE3cdtwj3BXcC5wEXD/b/9vFXBEcIxw7XBgcd5xYHLkcmlz8HN1dPl0gXUIdoN2' +
      'gHOAc4BzgHOAc4BzgHOAc4BzgHOAc4BzgHOAc4BzgHOAc4BzgHOAc4BzgHOAc4BzgHOAc4BzgHOAc4BzgHOAc4BzgHOA' +
      'c4BzgHOAc4BzgHOAc4BzgHOAc4BzgHOAc4Bz',
  },
  na: {
    centre: [0.00004, 0.06458, 0.03805],
    shift: [0, 0.04092, -0.02195],
    crownRise: 0.04747,
    skin: [0.4851, 0.2122, 0.1441],
    eye: [0.2159, 0.2016, 0.2122],
    piercings: {
      lobe_l: [0.1002, 0.0243, 0.0098],
      lobe_r: [-0.1036, 0.0228, 0.0096],
      rim_l: [0.1321, 0.1015, -0.0335],
      rim_r: [-0.133, 0.103, -0.0351],
      nostril: [0.0124, 0.0576, 0.1529],
      septum: [-0.0031, 0.057, 0.1524],
      brow: [-0.0509, 0.1277, 0.0958],
      lip: [0.011, 0.0306, 0.1207],
    },
    ratios:
      'LnYudi52LnYudi52LnYudi52LnYudi52LnYudi52LnYudi52LnYudi52LnYudi52LnYudi52LnYudi52LnYudi52LnYu' +
      'di52LnYudi52LnYudi52LnYudi52LnYudi52uGRYZVxmkGfUaCVqp2vUbfhwXnTWdgx423hUeuB8DoAmg7WFoYcMiSWK' +
      '64pBizmLCIu4ijaKe4l3iPWGy4QBgq9+C3u0d3d1gHTDc95xzW7ia/ZpumitZ6pmw2UMZaRktFPCVINWr1gqWwFeiWFn' +
      'ZsdsiXMmeWh9doGMht6MbJPXmFucDZ6ansue7p7dnpGeQZ4Fntqd053UnTedK5s8l2SRGIp8gg18fne8c+Nup2iwYlZe' +
      'W1v9WPZWU1UlVIhTZFvDW4pc410GYDNjqWdtbfxzkXr1gJSHwI5JlpGdk6M+px2ol6bGo/Sg5p6jneycrZwKnUSej6Cg' +
      'o3amzaezpseiTZwilIyLyINAfTh35XCZakBlP2FpXpRco1tQW0ZblWzAa8Vqi2rXayFvXnTJekCBfIeCjjGXyqCPqTqw' +
      'MLQBtYeyUa3MpsKgZJzTmZmYZJhimRuc36A3p8ut+bKEtcC0jrA+qa2fnJX5jC+GEICzeYdziW5Xax5qjGq8a5xsnoWj' +
      'g/GAGn9vf3SCrIfGjZ6ThJkCoceqGrVBvcrBs8IpwCG6FrHbpu6dzJdklOGSqJLuk4+XMJ55p8ex5LozwfbD3MK/vQK1' +
      'fKr8oO6ZVZSkjqaIbIM3gLd/g4EbhM2FEZ6om1eY9JX0laiYL504oj+nE63XtFy+hcfLzQfQYM4Xyfq/ZbPCpY2aopOE' +
      'kIaPPY/ZjxKTfZodptazeMDRyTnPoND5zXjHbr5ltVWuI6l1pHyfwZqpl0+XcJltnFme/K3mqzKpiKcSqMGqj66esjO3' +
      'Lb2WxEHMlNJb1vjWJtSUzbDC2bMfpOyXspG/kNKRapGtj3mQIZfVo6izXMI2zcTTetbi1WnSlMyRxfy+xLmMtXCxUq0w' +
      'qjapfarBrEqukrMmspiwO7C/sbK0F7iiux3A98Xtyz3QhNJK04XSZs/PyMC9w65cn1qUupDvk5SY9pc8kpCOlZJLntmt' +
      'ZbwIx5XNCNFv0nzSB9GNzXjIPcPTvve6LbfUs+ex1rHvstezKrFmsO2vz7Bbs8S2BroxvUHBJ8bIyVrKk8gsxpPD1L92' +
      'uU+vJ6KHlcSN0I0ulfCcCJyykpqKDIvZk9CgS62ntvO8ZMEbxa/If8vjyyPJnsQ3wG+8urgGtSuy6bD8sFyxialKqaKp' +
      'e6vwrvGyRbbvuOi7Dr9nwIW+YrrKtWCxj6wvplGd2pLYiY2FAYhukECYFZdJjQeEPILah1aRAZvXogapm65StEq6mL9w' +
      'wszBvb4ou8K3DLTnr0qsNKqaqaGp9Z4Xn/ufcKKGphKroK7hsJ+yDrQVtMaxl62iqIajPp4ymLyQk4gQgmp/gIErh/OL' +
      's4rdg2N98nvEf5KGz40olO2Z5Z9OpsCsNrJltcO1HbSvsdGuFquhppmiFKAcn/WeVZO0k+SUnpf1m9WgtqT5piioz6iu' +
      'qC2nKaQQoH2by5a5kbSLE4V/f5V8jnw7fnR/X35de+Z4KnmZfAOCqIerjH6RzpaXnCSib6a4qAKp9qclpn+jt581mymX' +
      'kpR6kz+T6YdhiKeJX4yrkKWV4JmMnPGdu54Kn2qedpxgmcaVEZIOji+JjINYftF6/3j9dyF3VnbQdfV1dXfXepp/ZoR9' +
      'iE2MgJARlU2ZSpyRnVydM5xSmoKXoJM8j3GLC4kBiMeHRn25feN+XoFehTiKrY7WkbWT1ZR0lUWV85O0kRCPQIzsiKaE' +
      'tH8he8N3YnVic9VxRXG9cdhypXS2d/d7VYD1gwGHE4pKjSmQDJKlkiCSypCyjqiLuoeTgzGAJ35NfSJ9o3P7c+V06nZQ' +
      'eqx+AoNqhp+I54mIinWKlokfiGyGaISDgYd9L3mOdfZy13DAbiFtt2yAbdpujXAZc7R2o3rsfVWAT4IqhL6FtobmhlOG' +
      'BIXkgt1/KnyCeLl1K3SVc4FzE2tLa+VrVm3ob2hzLHdxesR8IX6+fsR+TX6HfZd8MXu6eDN1n3H1bhxtXWt+aRZo1We6' +
      'aClqwGvGbZNwy3OSdmd4f3lAes56Envvek16C3kJd1B0NXFYbk9sRWvzavZqtWPNYydkGmXmZndpaWw5b3lx9XK9c/9z' +
      '43OIc/Fy2XHUbw1tZmqBaBlnn2UZZA5j9mLPYy1lpmY/aEBql2y2bhpwwXD3cPNwv3BJcHVvJW5QbBFquGeyZVdktmOU' +
      'Y6Rjxl3KXf9dql70X89h/WM7ZkFo1mngamtrjWtWa8dqwWkiaB9mRmTlYsBhjGBtX8Fevl5lX4BgvmEBY2tkBmaMZ6ho' +
      'PmlkaTZpxGgHaPpmnWX9Yztih2AdXy9exl22XcJdglmDWaxZNFo3W6FcQ179X7JhO2NrZCZlaWU/ZbBkvmN1YgRhtV+p' +
      'XsBd4VwqXMVbxFspXORcyl3AXs1f8mANYvNiiGO+Y5BjBGMnYglhwF9iXgRduluoWu5ZllmCWYRZ81b9ViVXlVdjWH5Z' +
      'vloOXGhduV7VX5Vg6WDWYGZgqF+1XrJdxVz+W1lb0lpxWjtaMlpcWr1aSFvyW7dcil1TXvteb1+aX2hf214JXhBdA1zw' +
      'Wt1Z2Vj7V19XDVfyVu9W0lXpVRFWZlb8VstXtlisWalao1t/XCFdeF2CXUZd0Vw4XJdbA1uIWita7FnCWaRZkVmTWbRZ' +
      '+FlaWtRaVVvNWy1ca1x2XD9cx1sjW2xarFnjWBZYTlejVihW4lXFVcNVH1cuV0FXYFeSV9ZXJVh4WMxYHVlnWaFZyFnY' +
      'WdJZulmWWW9ZTFkxWR9ZFVkNWQJZ9FjqWOlY81gIWSRZP1lXWWhZb1lpWVBZJFnsWLBYcVguWOlXpVdrVz9XI1cWVxZX' +
      'EFgQWBBYEFgQWBBYEFgQWBBYEFgQWBBYEFgQWBBYEFgQWBBYEFgQWBBYEFgQWBBYEFgQWBBYEFgQWBBYEFgQWBBYEFgQ' +
      'WBBYEFgQWBBYEFgQWBBYEFgQWBBYEFgQWBBY',
  },
  nb: {
    centre: [0.01113, 0.09116, 0.02314],
    shift: [0, 0.03045, -0.00725],
    crownRise: 0.04794,
    skin: [0.4851, 0.2502, 0.1946],
    eye: [0.0218, 0.0181, 0.0143],
    piercings: {
      lobe_l: [0.1066, 0.0482, -0.0213],
      lobe_r: [-0.0981, 0.0443, -0.0184],
      rim_l: [0.1442, 0.1183, -0.0528],
      rim_r: [-0.1321, 0.1229, -0.0511],
      nostril: [0.0228, 0.0798, 0.1357],
      septum: [0.0072, 0.0713, 0.1409],
      brow: [-0.0305, 0.1515, 0.092],
      lip: [0.0243, 0.0381, 0.1079],
    },
    ratios:
      'lHmUeZR5lHmUeZR5lHmUeZR5lHmUeZR5lHmUeZR5lHmUeZR5lHmUeZR5lHmUeZR5lHmUeZR5lHmUeZR5lHmUeZR5lHmU' +
      'eZR5lHmUeZR5lHmUeZR5lHmUeZR5lHmUeZR5G34vfkd+X35tfmt+X35jfo5+635zfxmAyoB+gTuC44Lygn2BEH7yeZh3' +
      'G3gRen97yHtoe0B7R3yjfiyBioJbgtaAhH6UfBl8unw1fQN9j3xAfDF8a3zffFt9tX3pfQZ+zIkRikGKS4oJikiJE4jy' +
      'hpeGXYcuiaaLOI59kFmSppPJk8SRII1Oh0KDboJjgyKEKYQChJWExYZsigWOC5DKjwCNSojZg7qBTYFggGJ+gXyqezF8' +
      'T36bgeiERoeliGKJC51NnTedy5zsm06a3JdxlYaU9pVqmbKdbqHAo5akJKRpojSfjZpDlciQ7I0/jBOLX4qIivOLvI5x' +
      'kjqWRJnrmrKatJj6lWyTkpCKjO6HX4Trgg6EC4gIjvSTRpjimlOcmrKestmxgLDDrn6skqnwpoumm6lPr0S1Jbn4uSq4' +
      'mrTMr+ipKaNFnEKWpZEtjo+L/okGihGMBZBKlQebZqDYpCqoSqoLq/CpUaZIoIGZQ5T5kSuT4ZfvnhKmpatlr52xNcjl' +
      'xzvGpMO0wL694rr5uMq5dL6rxSDM785ozaTIA8Iuui6xSaeyneiVUJArjNKIcIbVheOH7YxilOucCaUIrCGydrdju8a8' +
      'nroMtQWuVKjGpdSmNavKsdS4Cb/Ww+vGOt693VXblNda02zPTszDygbMvtBv17zc5N192sjTCMurwIe0PqcTm1WSK43d' +
      'ib+GhYNlgUqCcoeKkKmbb6ajr323V77MwwDHBMe0w6W+cbrduGG6t74DxQ/M29KZ2Ifcg/EV8UTuyOmm5NLfFdwg2o3a' +
      'Yt1X4QzkfeMm36DXic3pwLqxkKH/k/SLFolciHOGDIIYfUR7Gn+AiCeVGaJvrcC2P777w97HpclKycjHusY9x9/J086Y' +
      '1STdeeTJ6lPvCf3W/AT6Z/X877bqhOb44+finuJx4r3hhd/G2vvS5Mc7uY+nv5VsiJWCKYPKhVmFhn8sd+1xh3P0e7eI' +
      '2Jbzo6yuu7aAvKfA2sOcxlPJKMwqz/rSeNit357nLO+f9XX69f4L/6r8ivhx8zju4unW5ifklOBE3EvYktSTz8PHHrxB' +
      'rHCZi4eQewp4I3uff6V/23i5bqBnrmfXbr16w4hslrmhAqrbr1i0xbgsvo3E1coU0NPUgtq64anpHvFu9z78t/gS+W/3' +
      'TvQd8HDrIOdp4yjfLtlA0j/MfMdbwuq6uK85oPKNDH1Tcq5vtXI7dmB11G7nZdlfHWC/ZsBxxX5li6qVKZ20omSngKw0' +
      's3K7uMOJyiXQEtYk3bXktuug8SH2Ce2h7c7s8Ooh6HbkSeDJ21bWb88ByJ/Bj7yWtwuxbKfMmSuJVHnRbi5r8mvgbOhq' +
      '0WX0X5pcMl4XZa5vgnsnhjmOC5S+mDadRKLHqNywXrnnwFvHvc2X1GbbhuG25rDqwd6Q33XfzN523f/aONdY0oDM4sVM' +
      'v6W5+7R/sA+rXaMemHWJb3pOb7dpu2deZvxjt2C9XcZcll/EZvZwk3tFhE2Klo5fklKW1ZpmoDqn065Ntke99MNNygTQ' +
      '/tRH2afcw8+/0DDRZdEk0brPrcwoyLLC8byitzCzXK93q8OmS6DTlguKIny8cKdpxGUfY81g116lXRVebWE+aGdxmHrm' +
      'gfKGo4r2jWSRK5WbmQKfYqVUrEaztLk3v8DDoMcPy9/NtsDPwZLCMcN0w7bCa8CavOe3QLNmr2qso6lJpsqhkZvtkr+H' +
      'jnv/cKdpAmXWYZVfO17fXeteJ2LzZ4BvLneofZyCf4bQidSMxI8CkxCXS5yEoveou65Ws+q277msvAG/1bHwssazbrS5' +
      'tCq0SLIQrzKru6dZpcajDaJDn9+anZRvjLWClniybwppZmQeYehewl2sXc5eiWEVZv9rUXIveDN9VIGhhDCHQolaizaO' +
      'bZLfl6Ods6KlpqepI6xdrk+wcqNxpCill6WZpdekCaNGoDedxppsmb2YwJePlaSR5IumhJh8mnSIbeFnmWN1YGBeU10/' +
      'XS5eS2CyYzFoQ21VcvR2zHqxfal//YBEgkyEs4dejHCR95WQmVeckJ53oB2i65XAlkKXZpcKlwKWPJTukZSPxo3IjEWM' +
      'g4vQibqGMoKTfHl2fHAOa3NmvGLwXxVeIV39XKddL1+hYeNkrGiYbDxwPnNrddB2unezeGB6On0rgYuFlYnrjI6PoZFV' +
      'k8SUqYlViqqKm4oOivKIX4eKhbmDNIIggViAd38Rfth7unjndLFwbWxpaNpk32GSXwZeMF38XF9dY14IYDlixWRnZ9Vp' +
      '1mtRbVxuOG9JcPFxc3S6d1Z7vH6hgfyD34Vmh6uIIH+mf95/w39Af1N+HX3Be1l6/njId7h2rHVwdNZyzXBebqFruWjg' +
      'ZUtjGGFcXyRebV0mXUpd3V3cXjRgwmFXY8tkB2YMZ/Zn82g0auRrF263cHxzFHZWeEN63nsyfUp+pXYIdyx3Fne8diB2' +
      'VHVpdGNzRnIgcQNw8W7WbZlsM2uhad9n9GUGZEBiu2B9X49e8l2hXZdd1V1aXhlf/F/nYMhhmGJkY0dkV2WiZi1o+Gnu' +
      'a+Rtrm9DcbBy93MSdft1R3CKcJxwiHBTcABwkG8Eb1xuk22vbMJr1mrjaeZo4mfYZrhlfmQ8YxBiCmEsYHpf+l6sXoxe' +
      'mV7RXi9fqF8yYMZgY2EVYuhi4mP+ZDNmgGfZaCJqRWtHbDxtK24Kb8Vv/2gVaRZpDGn9aOpo0WiuaH9oQmj3Z6NnSmfs' +
      'ZotmL2bYZX5lHGW1ZFNk/WOzY3RjQ2MjYxFjDGMTYyZjQ2NrY55j3GMnZIBk42RKZbJlH2aNZvVmTmecZ+hnOWiKaNBo' +
      'gmWCZYJlgmWCZYJlgmWCZYJlgmWCZYJlgmWCZYJlgmWCZYJlgmWCZYJlgmWCZYJlgmWCZYJlgmWCZYJlgmWCZYJlgmWC' +
      'ZYJlgmWCZYJlgmWCZYJlgmWCZYJlgmWCZYJl',
  },
};
