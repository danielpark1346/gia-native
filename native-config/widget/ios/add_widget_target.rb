#!/usr/bin/env ruby
# 아이폰 프로젝트(ios/App/App.xcodeproj)에 홈 화면 위젯을 끼워 넣음. Codemagic 빌드 중에 한 번 실행됨.
#   1) 앱에 GiaWidgetPlugin.swift (앱 화면 ↔ 위젯을 잇는 부품) 추가
#   2) 위젯 확장(GiaWidget) 타깃을 새로 만들고 GiaWidget.swift 등을 넣음
#   3) 앱 안에 위젯 확장이 같이 들어가도록 연결
# 쓰는 법: ruby add_widget_target.rb <프로젝트 경로> <앱 번들 아이디> <버전> <빌드 번호>
require 'xcodeproj'

path, bundle, version, build = ARGV
abort '쓰는 법: add_widget_target.rb <xcodeproj> <bundle id> <version> <build>' unless path && bundle && version && build

NAME = 'GiaWidget'
project = Xcodeproj::Project.open(path)
app = project.targets.find { |t| t.name == 'App' } or abort 'App 타깃을 못 찾음'
if project.targets.any? { |t| t.name == NAME }
  puts '위젯 타깃이 이미 있음 → 건너뜀'
  exit 0
end

# 1) 앱에 부품 파일 추가 (파일은 ios/App/App/GiaWidgetPlugin.swift 에 미리 복사해 둠)
app_group = project.main_group.children.find { |g| g.display_name == 'App' } or abort 'App 폴더를 못 찾음'
plugin_ref = app_group.new_file('GiaWidgetPlugin.swift')
app.source_build_phase.add_file_reference(plugin_ref)
# 앨범 PDF를 바로 저장하고 여는 부품
app.source_build_phase.add_file_reference(app_group.new_file('GiaFilePlugin.swift'))
# 라디오: 앱 밖에서도 나오고 잠금화면에 단추가 뜨는 부품
app.source_build_phase.add_file_reference(app_group.new_file('GiaRadioPlugin.swift'))
# 시리로 말해서 기록: 코드 + 부르는 말(한국어)
app.source_build_phase.add_file_reference(app_group.new_file('GiaSay.swift'))
# 잠금화면 큰 카드(실시간 현황): GiaLive.swift 는 앱과 위젯에 모두, GiaLiveHost.swift 는 앱에만
live_ref = app_group.new_file('GiaLive.swift')
app.source_build_phase.add_file_reference(live_ref)
app.source_build_phase.add_file_reference(app_group.new_file('GiaLiveHost.swift'))
project.root_object.known_regions = (project.root_object.known_regions + ['ko']).uniq
strings = app_group.new_variant_group('AppShortcuts.strings')
ko = strings.new_file('ko.lproj/AppShortcuts.strings')
ko.name = 'ko'
app.resources_build_phase.add_file_reference(strings)

# 2) 위젯 확장 타깃 (파일은 ios/App/GiaWidget/ 에 미리 복사해 둠)
ext = project.new_target(:app_extension, NAME, :ios, '17.0', nil, :swift)
group = project.main_group.new_group(NAME, NAME)
ext.source_build_phase.add_file_reference(group.new_file('GiaWidget.swift'))
ext.source_build_phase.add_file_reference(live_ref)
group.new_file('Info.plist')
group.new_file("#{NAME}.entitlements")

ext.build_configurations.each do |config|
  s = config.build_settings
  s['PRODUCT_BUNDLE_IDENTIFIER'] = "#{bundle}.widget"
  s['PRODUCT_NAME'] = '$(TARGET_NAME)'
  s['INFOPLIST_FILE'] = "#{NAME}/Info.plist"
  s['GENERATE_INFOPLIST_FILE'] = 'NO'
  s['CODE_SIGN_ENTITLEMENTS'] = "#{NAME}/#{NAME}.entitlements"
  s['IPHONEOS_DEPLOYMENT_TARGET'] = '17.0'
  s['SWIFT_VERSION'] = '5.0'
  s['TARGETED_DEVICE_FAMILY'] = '1,2'
  s['MARKETING_VERSION'] = version
  s['CURRENT_PROJECT_VERSION'] = build
  s['SKIP_INSTALL'] = 'YES'
  s['APPLICATION_EXTENSION_API_ONLY'] = 'YES'
  s['LD_RUNPATH_SEARCH_PATHS'] = ['$(inherited)', '@executable_path/Frameworks', '@executable_path/../../Frameworks']
  s.delete('ASSETCATALOG_COMPILER_APPICON_NAME')
end

# 3) 앱을 만들 때 위젯도 같이 만들고, 앱 안(PlugIns)에 넣음
app.add_dependency(ext)
embed = app.copy_files_build_phases.find { |p| p.symbol_dst_subfolder_spec == :plug_ins } || app.new_copy_files_build_phase('Embed Foundation Extensions')
embed.symbol_dst_subfolder_spec = :plug_ins
embed.add_file_reference(ext.product_reference).settings = { 'ATTRIBUTES' => ['RemoveHeadersOnCopy'] }
res = app.build_phases.index(app.resources_build_phase)
app.build_phases.move(embed, res + 1) if res   # CocoaPods 스크립트 단계보다 앞에 둠 (뒤에 두면 Xcode가 '순환' 오류를 낼 수 있음)

project.save
puts "위젯 타깃 추가 완료: #{ext.name} (#{bundle}.widget, #{version} · #{build})"
