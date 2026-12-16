# Wraeclast Toolkit

เครื่องมือภาษาไทยสำหรับ Path of Exile 2 มี Weapon DPS, Off-hand, Regex Builder, Resistance และ Base Items เปิดเว็บแล้วใช้ได้เลย ข้อมูลไอเทมที่วางและ Preset จะเก็บในเบราว์เซอร์ของแต่ละคน

## อัปเดตเว็บ

เมื่อมีการบันทึกการแก้ไขในสาขา `main` GitHub Actions จะสร้างเว็บใหม่ให้ ลิงก์ที่ส่งให้เพื่อนใช้ได้ต่อจากเดิม ทุกวันประมาณ 03:17 น. ตามเวลาไทย ระบบจะดึงข้อมูล Base Items จาก [RePoE](https://repoe-fork.github.io/poe2/) แล้วเผยแพร่ หากแหล่งข้อมูลหรือการตรวจข้อมูลมีปัญหา เว็บที่เปิดอยู่จะใช้ชุดที่เผยแพร่ล่าสุด

GitHub อาจหยุดงานตามเวลาถ้าคลังโค้ดสาธารณะไม่มีความเคลื่อนไหว 60 วัน เข้า **Actions → Publish Wraeclast Toolkit** เพื่อเปิดงานอีกครั้ง หากต้องการอัปเดตทันทีให้กด **Run workflow** หลังเปิดงานแล้ว [เอกสาร GitHub Actions](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#schedule)

ข้อมูล Base Items อัปเดตเมื่อ RePoE มีข้อมูลใหม่ กฎการคำนวณ ตัวเลือก Regex และสถานะของหมวดอ้างอิงยังขึ้นกับการแก้ไขในคลังโค้ด
