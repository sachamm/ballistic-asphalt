// SPDX-License-Identifier: GPL-3.0-only
// The electric power plants of cars, cycles and trikes: [price, weight, spaces, DP, power factors]. A module of its own,
// so the equipment list can read it without loading the design rules.
export const PLANTS = {
  car1: [500,500,3,5,800], car2: [1000,700,4,8,1400], car3: [2000,900,5,10,2000],
  car4: [3000,1100,6,12,2600], car5: [6000,1000,6,12,3000], car6: [12000,2000,8,15,6700],
  cycle1: [500,100,1,2,400], cycle2: [1000,150,1,3,600], cycle3: [1500,175,2,4,800], cycle4: [2000,200,2,5,1000], cycle5: [3000,250,3,6,1200]
};
