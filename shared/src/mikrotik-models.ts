// Model codes and names checked against https://mikrotik.com/products/group/{switches,ethernet-routers,indoor-wireless}.
const models: [string, string, string, string, string][] = [
  ['crs326-in-r2','CRS326-24G-2S+INr2','CRS326-24G-2S+IN','Networking Switch','Desktop switch with 24x Gigabit Ethernet and 2x 10G SFP+.'],
  ['crs326-24g-rm','CRS326-24G-2S+RM','CRS326-24G-2S+RM','Networking Switch','Rackmount switch with 24x Gigabit Ethernet and 2x 10G SFP+.'],
  ['crs326-4c','CRS326-4C+20G+2Q+RM','CRS326-4C+20G+2Q+RM','Networking Switch','2.5G switch with combo ports and 40G uplinks.'],
  ['crs317','CRS317-1G-16S+RM','CRS317-1G-16S+RM','Networking Switch','Managed rackmount switch with 16x 10G SFP+ and Gigabit Ethernet.'],
  ['crs304','CRS304-4XG-IN','CRS304-4XG-IN','Networking Switch','Compact 10G Ethernet switch.'],
  ['crs312','CRS312-4C+8XG-RM','CRS312-4C+8XG-RM','Networking Switch','10G RJ45 rackmount switch with combo ports.'],
  ['crs320','CRS320-8P-8B-4S+RM','CRS320-8P-8B-4S+RM','Networking Switch','PoE++ switch with SFP+ uplinks.'],
  ['crs310-8g','CRS310-8G+2S+IN','CRS310-8G+2S+IN','Networking Switch','8x 2.5G Ethernet and 2x 10G SFP+.'],
  ['netpower-16p','CRS318-16P-2S+OUT','netPower 16P','Networking Switch','Outdoor switch with 16x Gigabit PoE and 2x 10G SFP+.'],
  ['crs354-48g','CRS354-48G-4S+2Q+RM','CRS354-48G-4S+2Q+RM','Networking Switch','48x Gigabit Ethernet, 4x 10G SFP+ and 2x 40G QSFP+.'],
  ['crs354-48p','CRS354-48P-4S+2Q+RM','CRS354-48P-4S+2Q+RM','Networking Switch','48x Gigabit PoE, 4x 10G SFP+ and 2x 40G QSFP+.'],
  ['css610-8g','CSS610-8G-2S+IN','CSS610-8G-2S+IN','Networking Switch','8x Gigabit Ethernet and 2x 10G SFP+.'],
  ['css610-8p','CSS610-8P-2S+IN','CSS610-8P-2S+IN','Networking Switch','8x Gigabit PoE and 2x 10G SFP+.'],
  ['rb5009-poe','RB5009UPr+S+IN','RB5009UPr+S+IN','Router','Indoor 2.5G router with PoE output and SFP+.'],
  ['rb5009-out','RB5009UPr+S+OUT','RB5009UPr+S+OUT','Router','Outdoor IP66 2.5G router with PoE and SFP+.'],
  ['hex-s-2025','E60iUGS','hEX S (2025)','Router','Wired router with 5x Gigabit Ethernet and 2.5G SFP.'],
  ['hex-refresh','E50UG','hEX refresh','Router','Compact wired ARM router with RouterOS v7.'],
  ['hex-poe','RB960PGS','hEX PoE','Router','5x Gigabit router with PoE output, USB and SFP.'],
  ['ccr2116','CCR2116-12G-4S+','CCR2116-12G-4S+','Router','16-core router with 4x 10G SFP+ and M.2.'],
  ['hap-ax2','C52iG-5HaxD2HaxD-TC','hAP ax²','Router','Dual-band Wi-Fi 6 router with PoE.'],
  ['hap-ax-lite','L41G-2axD','hAP ax lite','Router','Compact 2.4GHz Wi-Fi 6 router.'],
  ['hap-be-lite','A42G-HbeP','hAP be lite','Router','Dual-band Wi-Fi 7 router and access point with 2.5G Ethernet.'],
  ['cap-ax','cAPGi-5HaxD2HaxD','cAP ax','Wireless Bridge','Dual-band Wi-Fi 6 ceiling access point with PoE.'],
  ['wap-ax','wAPG-5HaxD2HaxD','wAP ax','Wireless Bridge','Outdoor IP54 Wi-Fi 6 access point with PoE.'],
];

export const mikrotikModels = models.map(([slug,modelNumber,label,category,description])=>({
  id:`mikrotik-${slug}`,name:`MikroTik ${label}`,modelNumber,brand:'MikroTik',category,description,
}));
