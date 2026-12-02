# Distributed under the OSI-approved BSD 3-Clause License.  See accompanying
# file LICENSE.rst or https://cmake.org/licensing for details.

cmake_minimum_required(VERSION ${CMAKE_VERSION}) # this file comes with cmake

# If CMAKE_DISABLE_SOURCE_CHANGES is set to true and the source directory is an
# existing directory in our source tree, calling file(MAKE_DIRECTORY) on it
# would cause a fatal error, even though it would be a no-op.
if(NOT EXISTS "D:/idf/.espressif/master/esp-idf/components/bootloader/subproject")
  file(MAKE_DIRECTORY "D:/idf/.espressif/master/esp-idf/components/bootloader/subproject")
endif()
file(MAKE_DIRECTORY
  "E:/idf-debuging/04_VIEWE_DesKonb/examples/viewe_desknob/examples/verify/build/bootloader"
  "E:/idf-debuging/04_VIEWE_DesKonb/examples/viewe_desknob/examples/verify/build/bootloader-prefix"
  "E:/idf-debuging/04_VIEWE_DesKonb/examples/viewe_desknob/examples/verify/build/bootloader-prefix/tmp"
  "E:/idf-debuging/04_VIEWE_DesKonb/examples/viewe_desknob/examples/verify/build/bootloader-prefix/src/bootloader-stamp"
  "E:/idf-debuging/04_VIEWE_DesKonb/examples/viewe_desknob/examples/verify/build/bootloader-prefix/src"
  "E:/idf-debuging/04_VIEWE_DesKonb/examples/viewe_desknob/examples/verify/build/bootloader-prefix/src/bootloader-stamp"
)

set(configSubDirs )
foreach(subDir IN LISTS configSubDirs)
    file(MAKE_DIRECTORY "E:/idf-debuging/04_VIEWE_DesKonb/examples/viewe_desknob/examples/verify/build/bootloader-prefix/src/bootloader-stamp/${subDir}")
endforeach()
if(cfgdir)
  file(MAKE_DIRECTORY "E:/idf-debuging/04_VIEWE_DesKonb/examples/viewe_desknob/examples/verify/build/bootloader-prefix/src/bootloader-stamp${cfgdir}") # cfgdir has leading slash
endif()
